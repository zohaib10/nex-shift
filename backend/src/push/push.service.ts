import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import type { PushCategory } from '../auth/preferences';
import { TransactionsService } from '../transactions/transactions.service';
import {
  ExpoPushClient,
  RECEIPTS_BATCH,
  SEND_BATCH,
  type ExpoPushMessage,
} from './expo-push-client';

/** What a notification says, and where tapping it goes in the app. */
export interface PushMessage {
  title: string;
  body: string;
  /** An app route, e.g. "/schedule" or "/requests". */
  url: string;
  /** Switch to this organization first, so the screen shows the right one. */
  orgId?: string;
}

/** Expo has receipts ready within minutes; check once after this. */
const RECEIPT_DELAY_MS = 15 * 60_000;

/** Last few characters of a token, for logs. Tokens are never logged whole. */
const tail = (token: string) => `…${token.slice(-6, -1)}`;

/**
 * Push notifications, beside the emails (shifts/shift-notifications.service.ts).
 * Sends to every registered phone of each user, unless they've muted the
 * category or the account is deleted. Never throws: a failed push is logged
 * and whatever triggered it still succeeds. Tokens Expo says are dead (the
 * app was deleted, or notifications revoked for good) are removed, both from
 * the send response and from the receipts checked later.
 *
 * PUSH_TRANSPORT=expo (default) sends; =log only logs, e.g. for a local
 * backend that shouldn't reach real phones.
 */
@Injectable()
export class PushService implements OnModuleDestroy {
  private readonly logger = new Logger(PushService.name);
  private readonly client: ExpoPushClient;
  private readonly logOnly: boolean;
  private timers = new Set<NodeJS.Timeout>();

  constructor(
    config: ConfigService,
    private prisma: PrismaService,
    private events: TransactionsService,
  ) {
    this.client = new ExpoPushClient(config.get<string>('EXPO_ACCESS_TOKEN'));
    this.logOnly = config.get<string>('PUSH_TRANSPORT') === 'log';
  }

  onModuleDestroy() {
    this.timers.forEach(clearTimeout);
  }

  async send(
    userIds: string[],
    category: PushCategory,
    message: PushMessage,
  ): Promise<void> {
    if (!userIds.length) return;
    const started = Date.now();
    try {
      const devices = await this.prisma.pushDevice.findMany({
        where: {
          userId: { in: [...new Set(userIds)] },
          user: {
            deletedAt: null,
            NOT: { mutedPushCategories: { has: category } },
          },
        },
        select: { token: true, userId: true },
      });
      if (!devices.length) return;
      if (this.logOnly) {
        this.logger.log(
          `push: (log only) category=${category} users=${new Set(devices.map((d) => d.userId)).size} devices=${devices.length} url=${message.url}`,
        );
        return;
      }

      const messages: ExpoPushMessage[] = devices.map((d) => ({
        to: d.token,
        title: message.title,
        body: message.body,
        // userId: the app shows it only while that person is signed in on the phone.
        data: {
          url: message.url,
          userId: d.userId,
          ...(message.orgId ? { orgId: message.orgId } : {}),
        },
        sound: 'default',
        channelId: 'default',
        priority: 'high',
      }));

      const receiptTokens = new Map<string, string>();
      const dead: string[] = [];
      let sent = 0;
      for (let i = 0; i < messages.length; i += SEND_BATCH) {
        const batch = messages.slice(i, i + SEND_BATCH);
        const tickets = await this.client.send(batch);
        tickets.forEach((t, j) => {
          const token = batch[j].to;
          if (t.status === 'ok') {
            sent++;
            receiptTokens.set(t.id, token);
          } else if (t.details?.error === 'DeviceNotRegistered') {
            dead.push(token);
          } else {
            this.logger.warn(
              `push: refused category=${category} device=${tail(token)} error=${t.details?.error ?? 'unknown'}`,
            );
          }
        });
      }
      await this.forget(dead, 'send');
      this.logger.log(
        `push: sent category=${category} devices=${sent}/${messages.length} url=${message.url}`,
      );
      if (receiptTokens.size) this.checkReceiptsLater(receiptTokens);
      // Expo accepted them; whether each phone shows it comes later (receipts).
      this.events.record({
        action: 'PUSH_NOTIFICATION_SENT',
        organizationId: message.orgId,
        durationMs: Date.now() - started,
        metadata: {
          category,
          recipientCount: new Set(devices.map((d) => d.userId)).size,
          deviceCount: messages.length,
          acceptedCount: sent,
          delivery: 'ACCEPTED_BY_EXPO',
        },
      });
    } catch (e) {
      this.logger.error(
        `push: failed category=${category}: ${(e as Error).message}`,
      );
      this.events.record({
        action: 'PUSH_NOTIFICATION_FAILED',
        status: 'FAILURE',
        organizationId: message.orgId,
        durationMs: Date.now() - started,
        errorCode: (e as Error).name.slice(0, 80),
        metadata: { category, recipientCount: new Set(userIds).size },
      });
    }
  }

  /** Register (or move to this user) a phone's token; refreshes when it was last seen. */
  async register(userId: string, token: string, platform: string) {
    await this.prisma.pushDevice.upsert({
      where: { token },
      create: { userId, token, platform },
      update: { userId, platform, lastSeenAt: new Date() },
    });
    this.logger.log(
      `push: device registered user=${userId} platform=${platform}`,
    );
    return { success: true };
  }

  /** Stop sending to this phone for this user (sign-out). Someone else's token is left alone. */
  async unregister(userId: string, token: string) {
    const { count } = await this.prisma.pushDevice.deleteMany({
      where: { token, userId },
    });
    if (count) this.logger.log(`push: device removed user=${userId}`);
    return { success: true };
  }

  /** Every phone of this user: a sign-out that ends all their sessions. */
  async unregisterAll(userId: string) {
    const { count } = await this.prisma.pushDevice.deleteMany({
      where: { userId },
    });
    if (count)
      this.logger.log(
        `push: all devices removed user=${userId} count=${count}`,
      );
    return { success: true };
  }

  /** Receipts say whether Apple / Google took each message; dead tokens are removed. */
  private checkReceiptsLater(tokens: Map<string, string>) {
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      void this.checkReceipts(tokens);
    }, RECEIPT_DELAY_MS);
    timer.unref();
    this.timers.add(timer);
  }

  async checkReceipts(tokens: Map<string, string>) {
    try {
      const ids = [...tokens.keys()];
      const dead: string[] = [];
      for (let i = 0; i < ids.length; i += RECEIPTS_BATCH) {
        const receipts = await this.client.receipts(
          ids.slice(i, i + RECEIPTS_BATCH),
        );
        for (const [id, r] of Object.entries(receipts)) {
          if (r.status !== 'error') continue;
          const token = tokens.get(id);
          if (r.details?.error === 'DeviceNotRegistered' && token)
            dead.push(token);
          else
            this.logger.warn(
              `push: not delivered device=${token ? tail(token) : '?'} error=${r.details?.error ?? 'unknown'}`,
            );
        }
      }
      await this.forget(dead, 'receipt');
    } catch (e) {
      this.logger.warn(`push: receipts check failed: ${(e as Error).message}`);
      this.events.record({
        action: 'BACKGROUND_JOB_FAILED',
        status: 'FAILURE',
        errorCode: (e as Error).name.slice(0, 80),
        metadata: { job: 'push_receipts' },
      });
    }
  }

  private async forget(tokens: string[], from: 'send' | 'receipt') {
    if (!tokens.length) return;
    const { count } = await this.prisma.pushDevice.deleteMany({
      where: { token: { in: tokens } },
    });
    this.logger.log(
      `push: removed ${count} unregistered device(s) from=${from}`,
    );
  }
}
