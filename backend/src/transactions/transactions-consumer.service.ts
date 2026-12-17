import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import type { Consumer, KafkaMessage } from 'kafkajs';
import type { Prisma } from '@prisma/client';
import { KafkaService } from '../kafka/kafka.service';
import { PrismaService } from '../prisma/prisma.service';
import { CATEGORY_OF, type TransactionEvent } from './transaction-event';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SOURCES = new Set(['WEB', 'MOBILE', 'AI', 'SYSTEM']);
const RECONNECT_MS = 30_000;
const RETENTION_EVERY_MS = 60 * 60_000;

/** How long stored events are kept (days). Needs product/legal approval before launch (see backend/CLAUDE.md, Transactions). */
const ACTIVITY_RETENTION_DAYS = Number(
  process.env.TRANSACTIONS_ACTIVITY_RETENTION_DAYS ?? 90,
);
const RETENTION_DAYS = Number(process.env.TRANSACTIONS_RETENTION_DAYS ?? 730);

/**
 * Reads `nexshift.events` (group KAFKA_GROUP_ID) into the `transactions`
 * table. At least once: a batch's offsets are committed only after its rows
 * are saved, and the event id is the table's key, so a redelivered event is
 * stored once. A message that isn't a valid event is skipped (and counted),
 * never retried forever. App activity of deleted (or unknown) users is
 * dropped, safely against a deletion running at the same time. A database error fails the batch, which KafkaJS
 * retries from the last committed offset.
 */
@Injectable()
export class TransactionsConsumer
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(TransactionsConsumer.name);
  private consumer: Consumer | null = null;
  private retryTimer?: NodeJS.Timeout;
  private lastRetention = 0;
  private stopped = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly kafka: KafkaService,
  ) {}

  onApplicationBootstrap() {
    if (!this.kafka.isEnabled()) return;
    void this.start();
  }

  onModuleDestroy() {
    this.stopped = true;
    clearTimeout(this.retryTimer);
    // KafkaService disconnects the consumer itself.
  }

  private async start() {
    const groupId = process.env.KAFKA_GROUP_ID || 'nexshift-transactions';
    this.consumer ??= this.kafka.createConsumer(groupId);
    if (!this.consumer) return;
    try {
      await this.consumer.connect();
      await this.consumer.subscribe({
        topic: this.kafka.topic,
        fromBeginning: true,
      });
      await this.consumer.run({
        eachBatchAutoResolve: false,
        eachBatch: async (payload) => {
          const { batch } = payload;
          await this.save(batch.messages, batch.partition);
          const last = batch.messages.at(-1);
          // Only now is the batch's offset committed (at least once).
          if (last) payload.resolveOffset(last.offset);
          await payload.heartbeat();
          await this.retention();
        },
      });
      this.logger.log(
        `Consumer running group=${groupId} topic=${this.kafka.topic}`,
      );
    } catch (error) {
      // Broker down at startup: try again later, without blocking anything.
      this.logger.warn(
        `Consumer could not start: ${(error as Error).name}; retrying in ${RECONNECT_MS / 1000}s`,
      );
      await this.consumer.disconnect().catch(() => undefined);
      if (!this.stopped) {
        this.retryTimer = setTimeout(() => void this.start(), RECONNECT_MS);
        this.retryTimer.unref();
      }
    }
  }

  /** Parses and stores one batch. Throws only on a database error (so the batch is retried). */
  async save(messages: KafkaMessage[], partition = 0): Promise<number> {
    const rows: Prisma.TransactionEventCreateManyInput[] = [];
    let invalid = 0;
    for (const m of messages) {
      const event = parseEvent(m.value?.toString('utf8'));
      if (event) rows.push(toRow(event));
      else invalid++;
    }
    if (invalid) {
      this.logger.warn(
        `consumer: skipped ${invalid} invalid message(s) partition=${partition} last offset=${messages.at(-1)?.offset}`,
      );
    }
    if (rows.length === 0) return 0;

    return this.prisma.$transaction(async (tx) => {
      const keep = await this.withoutDeletedUsersActivity(tx, rows);
      return keep.length ? this.insert(tx, keep) : 0;
    });
  }

  /**
   * App activity is personal: an account's activity is deleted with it, and
   * activity still queued or in Kafka must not bring it back. So ACTIVITY
   * events are kept only for users who exist and aren't deleted, checked in
   * one query per batch. Their rows are locked FOR SHARE until this batch
   * commits, which orders it against AccountDeletionService.anonymize (FOR
   * UPDATE on the same row, then deleting the activity, then deletedAt):
   * - this batch first: the deletion waits, then deletes what was inserted;
   * - the deletion first: this waits, re-reads the row, sees deletedAt and
   *   drops the events.
   * Business, auth and system events are kept as they are (retention applies).
   */
  private async withoutDeletedUsersActivity(
    tx: Prisma.TransactionClient,
    rows: Prisma.TransactionEventCreateManyInput[],
  ) {
    const activityUsers = [
      ...new Set(
        rows
          .filter((r) => r.category === 'ACTIVITY' && r.userId)
          .map((r) => r.userId!),
      ),
    ].sort(); // a fixed order, so two batches can't deadlock on each other
    const live = new Set<string>();
    if (activityUsers.length) {
      const found = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM users
         WHERE id = ANY(${activityUsers}::text[]) AND "deletedAt" IS NULL
         ORDER BY id
           FOR SHARE`;
      for (const u of found) live.add(u.id);
    }
    const keep = rows.filter(
      (r) => r.category !== 'ACTIVITY' || (!!r.userId && live.has(r.userId)),
    );
    const dropped = rows.length - keep.length;
    if (dropped) {
      this.logger.log(
        `consumer: dropped ${dropped} activity event(s) of deleted or unknown users`,
      );
    }
    return keep;
  }

  /** The insert itself; duplicates (redelivered events) are ignored. */
  private async insert(
    tx: Prisma.TransactionClient,
    rows: Prisma.TransactionEventCreateManyInput[],
  ): Promise<number> {
    const { count } = await tx.transactionEvent.createMany({
      data: rows,
      skipDuplicates: true,
    });
    return count;
  }

  /** Hourly: drop events past their retention. */
  private async retention() {
    if (Date.now() - this.lastRetention < RETENTION_EVERY_MS) return;
    this.lastRetention = Date.now();
    const days = (n: number) => new Date(Date.now() - n * 86_400_000);
    await this.prisma.transactionEvent.deleteMany({
      where: {
        OR: [
          {
            category: { in: ['ACTIVITY', 'SYSTEM'] },
            occurredAt: { lt: days(ACTIVITY_RETENTION_DAYS) },
          },
          { occurredAt: { lt: days(RETENTION_DAYS) } },
        ],
      },
    });
  }
}

/** A valid event from a message's text, or null. Checks the fields the table needs and the known action names. */
export function parseEvent(text: string | undefined): TransactionEvent | null {
  if (!text) return null;
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch {
    return null;
  }
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const e = v as Partial<TransactionEvent>;
  if (typeof e.eventId !== 'string' || !UUID.test(e.eventId)) return null;
  if (typeof e.action !== 'string' || !(e.action in CATEGORY_OF)) return null;
  if (e.category !== CATEGORY_OF[e.action]) return null;
  if (e.status !== 'SUCCESS' && e.status !== 'FAILURE') return null;
  if (typeof e.source !== 'string' || !SOURCES.has(e.source)) return null;
  if (typeof e.schemaVersion !== 'number') return null;
  if (typeof e.timestamp !== 'string' || isNaN(Date.parse(e.timestamp)))
    return null;
  return e as TransactionEvent;
}

const str = (v: unknown, max = 200) =>
  typeof v === 'string' && v.length <= max ? v : null;
const obj = (v: unknown) =>
  v && typeof v === 'object' && !Array.isArray(v)
    ? (v as Prisma.InputJsonObject)
    : undefined;

function toRow(e: TransactionEvent): Prisma.TransactionEventCreateManyInput {
  return {
    eventId: e.eventId,
    schemaVersion: e.schemaVersion,
    action: e.action,
    category: e.category,
    status: e.status,
    occurredAt: new Date(e.timestamp),
    userId: str(e.userId),
    targetUserId: str(e.targetUserId),
    organizationId: str(e.organizationId),
    locationId: str(e.locationId),
    role: str(e.role, 40),
    entityType: str(e.entityType, 60),
    entityId: str(e.entityId),
    sessionId: str(e.sessionId, 100),
    correlationId: str(e.correlationId, 100),
    source: e.source,
    platform: str(e.platform, 20),
    appVersion: str(e.appVersion, 40),
    osVersion: str(e.osVersion, 40),
    timezone: str(e.timezone, 64),
    previousState: obj(e.previousState),
    newState: obj(e.newState),
    metadata: obj(e.metadata),
    durationMs:
      typeof e.durationMs === 'number' && Number.isFinite(e.durationMs)
        ? Math.round(e.durationMs)
        : null,
    errorCode: str(e.errorCode, 80),
  };
}
