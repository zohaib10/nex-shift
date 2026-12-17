import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { KafkaService } from '../kafka/kafka.service';
import { PrismaService } from '../prisma/prisma.service';
import type { TransactionEvent } from './transaction-event';
import { toMessage } from './transactions.service';

const POLL_MS = 5000;
const BATCH = 100;
/** Drain at most this many batches per tick, so one tick can't run forever. */
const MAX_BATCHES_PER_TICK = 10;
/** A claim older than this was abandoned (an instance died mid-publish): take it over. */
const CLAIM_TIMEOUT = "interval '2 minutes'";
/** Published rows are kept this long, then deleted. Unpublished rows are never deleted. */
const KEEP_PUBLISHED_DAYS = 7;
const CLEANUP_EVERY_MS = 60 * 60_000;

/**
 * Sends outbox events to Kafka in the background: every five seconds, claims
 * up to 100 due rows (FOR UPDATE SKIP LOCKED, so several backend instances
 * never take the same row), publishes them in one request, then marks them
 * published, or puts them back with a growing delay (5 s, 10 s, … up to
 * 10 min). Never discards an unpublished event. Off while Kafka is off: rows
 * wait, and go out once it's on.
 */
@Injectable()
export class OutboxPublisher
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(OutboxPublisher.name);
  private timer?: NodeJS.Timeout;
  private running = false;
  private lastCleanup = 0;

  constructor(
    private readonly prisma: PrismaService,
    private readonly kafka: KafkaService,
  ) {}

  onApplicationBootstrap() {
    if (!this.kafka.isEnabled()) return;
    this.timer = setInterval(() => void this.tick(), POLL_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  /** One cycle; skipped if the previous one is still running. Returns how many were published. */
  async tick(): Promise<number> {
    if (this.running) return 0;
    this.running = true;
    let published = 0;
    try {
      for (let i = 0; i < MAX_BATCHES_PER_TICK; i++) {
        const { sent, claimed } = await this.publishBatch();
        published += sent;
        if (claimed < BATCH || sent < claimed) break;
      }
      await this.cleanup();
    } catch (error) {
      this.logger.warn(`outbox: cycle failed: ${(error as Error).name}`);
    } finally {
      this.running = false;
    }
    return published;
  }

  private async publishBatch(): Promise<{ claimed: number; sent: number }> {
    // Times are UTC "timestamp without time zone", as Prisma writes them.
    const rows = await this.prisma.$queryRawUnsafe<
      { id: string; payload: TransactionEvent }[]
    >(
      `UPDATE outbox_events SET status = 'processing', claimed_at = (now() AT TIME ZONE 'UTC')
        WHERE id IN (
          SELECT id FROM outbox_events
           WHERE (status = 'pending' AND next_attempt_at <= (now() AT TIME ZONE 'UTC'))
              OR (status = 'processing' AND claimed_at < (now() AT TIME ZONE 'UTC') - ${CLAIM_TIMEOUT})
           ORDER BY created_at
           LIMIT ${BATCH}
           FOR UPDATE SKIP LOCKED)
        RETURNING id, payload`,
    );
    if (rows.length === 0) return { claimed: 0, sent: 0 };
    const ids = rows.map((r) => r.id);

    const ok = await this.kafka.publishBatch(
      this.kafka.topic,
      rows.map((r) => toMessage(r.payload)),
    );
    if (ok) {
      await this.prisma.outboxEvent.updateMany({
        where: { id: { in: ids } },
        data: { status: 'published', publishedAt: new Date(), claimedAt: null },
      });
      return { claimed: rows.length, sent: rows.length };
    }
    await this.prisma.$executeRawUnsafe(
      `UPDATE outbox_events
          SET status = 'pending', claimed_at = NULL, attempts = attempts + 1,
              next_attempt_at = (now() AT TIME ZONE 'UTC')
                + LEAST(interval '10 minutes', interval '5 seconds' * power(2, LEAST(attempts, 10)))
        WHERE id = ANY($1::uuid[])`,
      ids,
    );
    this.logger.warn(`outbox: publish failed, ${ids.length} events will retry`);
    return { claimed: rows.length, sent: 0 };
  }

  /** Hourly: forget events published more than a week ago. */
  private async cleanup() {
    if (Date.now() - this.lastCleanup < CLEANUP_EVERY_MS) return;
    this.lastCleanup = Date.now();
    const { count } = await this.prisma.outboxEvent.deleteMany({
      where: {
        status: 'published',
        publishedAt: {
          lt: new Date(Date.now() - KEEP_PUBLISHED_DAYS * 86_400_000),
        },
      },
    });
    if (count) this.logger.log(`outbox: removed ${count} published events`);
  }
}
