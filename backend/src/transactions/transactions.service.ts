import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { createHash, randomUUID } from 'crypto';
import type { Prisma } from '@prisma/client';
import { currentRequest, type RequestContext } from '../common/request-context';
import { KafkaService } from '../kafka/kafka.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  CATEGORY_OF,
  SCHEMA_VERSION,
  type CreateTransactionEvent,
  type TransactionEvent,
  type TransactionPlatform,
  type TransactionSource,
} from './transaction-event';

/** Ordinary events waiting for Kafka; beyond this, new ones are dropped (and counted). */
const QUEUE_LIMIT = 5000;
/** Flush when this many are waiting, or every FLUSH_MS. */
const FLUSH_AT = 200;
const FLUSH_MS = 2000;
/** One Kafka request at most this big. */
const SEND_MAX = 500;

/**
 * Records transaction events. The one place that builds them (id, time,
 * schema version, category, and who/where from the current request) and
 * decides where they go:
 *
 * - Important business and security events go to the outbox table, in the
 *   database transaction that makes the change (`outbox()` inside a batch
 *   `$transaction([...])`, or `recordWithinTransaction(tx, …)` inside an
 *   interactive one), or on their own with `recordDurable()`. They're kept
 *   even while Kafka is off, and OutboxPublisher sends them on.
 * - Ordinary analytics (`record()`) go to a bounded in-memory queue, sent to
 *   Kafka in batches in the background. Best effort: never awaited, never
 *   throws, lost on a crash, and not collected at all while Kafka is off.
 *
 * Business code never talks to Kafka itself.
 */
@Injectable()
export class TransactionsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TransactionsService.name);
  private queue: TransactionEvent[] = [];
  private timer?: NodeJS.Timeout;
  private flushing = false;
  private dropped = 0;

  constructor(
    private readonly prisma: PrismaService,
    private readonly kafka: KafkaService,
  ) {}

  onModuleInit() {
    if (!this.kafka.isEnabled()) return;
    this.timer = setInterval(() => void this.flush(), FLUSH_MS);
    this.timer.unref();
  }

  async onModuleDestroy() {
    clearInterval(this.timer);
    await this.flush();
  }

  /** Whether ordinary analytics are collected at all (only while Kafka is on). */
  collecting(): boolean {
    return this.kafka.isEnabled();
  }

  /** The full event: central id, time, version and category; request context for the rest. */
  build(e: CreateTransactionEvent): TransactionEvent {
    const ctx = currentRequest();
    const event: TransactionEvent = {
      ...e,
      eventId: e.eventId ?? randomUUID(),
      schemaVersion: SCHEMA_VERSION,
      category: CATEGORY_OF[e.action],
      status: e.status ?? 'SUCCESS',
      timestamp: e.timestamp ?? new Date().toISOString(),
      userId: e.userId ?? ctx?.userId,
      correlationId: e.correlationId ?? ctx?.requestId,
      source: e.source ?? sourceOf(ctx),
      platform: e.platform ?? platformOf(ctx),
      appVersion: e.appVersion ?? ctx?.clientVersion,
    };
    for (const k of Object.keys(event) as (keyof TransactionEvent)[]) {
      if (event[k] === undefined) delete event[k];
    }
    return event;
  }

  /**
   * The outbox insert for an important event, to put in the same batch
   * `$transaction([...])` as the change, so both commit or neither does.
   * A repeated deterministic id is ignored, not an error.
   */
  outbox(e: CreateTransactionEvent) {
    return this.prisma.outboxEvent.createMany({
      data: [toOutboxRow(this.build(e))],
      skipDuplicates: true,
    });
  }

  /** The same, inside an interactive `$transaction(async (tx) => …)`. */
  async recordWithinTransaction(
    tx: Prisma.TransactionClient,
    e: CreateTransactionEvent,
  ): Promise<void> {
    await tx.outboxEvent.createMany({
      data: [toOutboxRow(this.build(e))],
      skipDuplicates: true,
    });
  }

  /**
   * An important event that isn't tied to one database change (a sign-in,
   * an account deletion step). Rejects if it couldn't be saved: callers
   * decide whether that fails what they're doing.
   */
  async recordDurable(e: CreateTransactionEvent): Promise<void> {
    await this.prisma.outboxEvent.createMany({
      data: [toOutboxRow(this.build(e))],
      skipDuplicates: true,
    });
  }

  /** An ordinary analytics event: queued for Kafka, never awaited, never throws. */
  record(e: CreateTransactionEvent): void {
    if (!this.kafka.isEnabled()) return;
    try {
      this.enqueue([this.build(e)]);
    } catch (error) {
      this.logger.warn(`record failed: ${(error as Error).name}`);
    }
  }

  /** Several already-built events (from the apps' batches). Same rules as record(). */
  enqueue(events: TransactionEvent[]): number {
    if (!this.kafka.isEnabled()) return 0;
    const room = Math.max(0, QUEUE_LIMIT - this.queue.length);
    const accepted = events.slice(0, room);
    if (accepted.length < events.length) {
      if (this.dropped === 0) {
        this.logger.warn(
          'analytics queue full: dropping events until Kafka catches up',
        );
      }
      this.dropped += events.length - accepted.length;
    }
    this.queue.push(...accepted);
    if (this.queue.length >= FLUSH_AT) void this.flush();
    return accepted.length;
  }

  /** Sends what's queued; one flush at a time. On failure the events stay queued (bounded) for the next try. */
  async flush(): Promise<void> {
    if (this.flushing || this.queue.length === 0) return;
    this.flushing = true;
    try {
      while (this.queue.length) {
        const batch = this.queue.slice(0, SEND_MAX);
        const ok = await this.kafka.publishBatch(
          this.kafka.topic,
          batch.map(toMessage),
        );
        if (!ok) break;
        this.queue.splice(0, batch.length);
        if (this.dropped) {
          this.logger.warn(
            `analytics queue recovered after dropping ${this.dropped} events`,
          );
          this.dropped = 0;
        }
      }
    } finally {
      this.flushing = false;
    }
  }
}

/** A Kafka message: JSON, keyed so one organization's (or person's) events stay in order on one partition. */
export function toMessage(e: TransactionEvent) {
  return {
    key: e.organizationId ?? e.userId ?? e.eventId,
    value: JSON.stringify(e),
  };
}

function toOutboxRow(e: TransactionEvent) {
  return { id: e.eventId, payload: e as unknown as Prisma.InputJsonObject };
}

function sourceOf(ctx: RequestContext | undefined): TransactionSource {
  if (!ctx) return 'SYSTEM';
  if (ctx.via === 'ai') return 'AI';
  if (ctx.client === 'web' || ctx.client === 'browser') return 'WEB';
  if (['ios', 'android', 'mobile'].includes(ctx.client)) return 'MOBILE';
  return 'SYSTEM';
}

function platformOf(
  ctx: RequestContext | undefined,
): TransactionPlatform | undefined {
  if (ctx?.client === 'ios') return 'IOS';
  if (ctx?.client === 'android') return 'ANDROID';
  if (ctx?.client === 'web' || ctx?.client === 'browser') return 'WEB';
  return undefined;
}

/** A UUID (v5 layout) derived from a key: the same key always gives the same id, so repeats collapse. */
export function uuidFromKey(key: string): string {
  const h = createHash('sha1').update(`nexshift:${key}`).digest();
  h[6] = (h[6] & 0x0f) | 0x50;
  h[8] = (h[8] & 0x3f) | 0x80;
  const x = h.subarray(0, 16).toString('hex');
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
}
