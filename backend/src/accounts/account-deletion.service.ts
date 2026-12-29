import { randomUUID } from 'crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import type { Prisma, User } from '@prisma/client';
import type { User as SupabaseUser } from '@supabase/supabase-js';
import { PrismaService } from '../prisma/prisma.service';
import { SupabaseService } from '../supabase/supabase.service';
import { AppleService, appleIdentitySub } from '../apple/apple.service';
import { AppleApiError } from '../apple/apple-client';
import { ShiftNotificationsService } from '../shifts/shift-notifications.service';
import { OPEN_REQUEST_STATUSES } from '../shifts/shift-request';
import { audit, type AuditEvent } from '../common/audit-log';
import {
  RECENT_AUTH_MAX_AGE_SECONDS,
  assertRecentSignIn,
  isRecentSignIn,
} from '../auth/recent-auth';
import {
  ANONYMIZED_USER,
  anonymizedEmail,
  deletedSupabaseId,
} from './anonymize';
import { TransactionsService } from '../transactions/transactions.service';

/** Finished deletions; 'pending' means data is gone but an external step will be retried. */
export type DeletionStatus = 'completed' | 'pending';

const SWEEP_EVERY_MS = 15 * 60_000;
const FIRST_SWEEP_AFTER_MS = 60_000;

type Db = Prisma.TransactionClient | PrismaService;

/**
 * Deleting your own account (DELETE /auth/me).
 *
 * 1. Checks: typed DELETE, signed in within ten minutes, owns no
 *    organization, and (with Apple linked) a revocable Apple token on file.
 * 2. One database transaction, holding a lock on the user row: anonymize
 *    the user, drop memberships, positions, availability, auth codes and
 *    AI conversations,
 *    unassign their upcoming shifts and cancel open requests. From here the
 *    account is refused on every route (AuthGuard checks deletedAt), on every
 *    device, even with a token that hasn't expired.
 * 3. Outside the database, each step safe to repeat: revoke the Apple
 *    token, then delete the Supabase auth user (which also ends its refresh
 *    sessions). A failure leaves the deletion pending; the client can call
 *    again, and a sweep here retries every 15 minutes.
 *
 * Past shifts, requests and invites stay for the organization's records,
 * pointing at the anonymized "Deleted User".
 */
@Injectable()
export class AccountDeletionService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(AccountDeletionService.name);
  private timers: NodeJS.Timeout[] = [];

  constructor(
    private prisma: PrismaService,
    private supabase: SupabaseService,
    private apple: AppleService,
    private notifications: ShiftNotificationsService,
    private events: TransactionsService,
  ) {}

  onApplicationBootstrap() {
    if (process.env.NODE_ENV === 'test') return;
    const first = setTimeout(
      () => void this.resumePending(),
      FIRST_SWEEP_AFTER_MS,
    );
    const every = setInterval(() => void this.resumePending(), SWEEP_EVERY_MS);
    first.unref();
    every.unref();
    this.timers = [first, every];
  }

  onModuleDestroy() {
    this.timers.forEach(clearTimeout);
  }

  /** What deleting would involve, for the confirmation screen. Changes nothing. */
  async preview(user: User, supabaseUser: SupabaseUser, accessToken: string) {
    const owned = await this.ownedOrganizations(user.id);
    const organizations = await Promise.all(
      owned.map(async (org) => ({
        id: org.id,
        name: org.name,
        eligibleNewOwners: await this.eligibleNewOwners(org.id, user.id),
      })),
    );
    const appleLinked = appleIdentitySub(supabaseUser) !== null;
    const memberships = await this.prisma.orgMember.count({
      where: { userId: user.id },
    });
    return {
      providers: providersOf(supabaseUser),
      reauthRequired: !isRecentSignIn(accessToken),
      recentAuthMinutes: RECENT_AUTH_MAX_AGE_SECONDS / 60,
      memberships,
      ownedOrganizations: organizations,
      apple: {
        linked: appleLinked,
        reauthRequired:
          appleLinked &&
          this.apple.configured &&
          !(await this.apple.hasCredential(user.id)),
      },
    };
  }

  async deleteAccount(
    user: User,
    supabaseUser: SupabaseUser,
    accessToken: string,
    confirm: string,
  ): Promise<{ status: DeletionStatus; reference: string }> {
    // The DTO checks this too; a deletion must never run without it.
    if (confirm !== 'DELETE') {
      throw new BadRequestException('Type DELETE to confirm.');
    }
    const correlationId = randomUUID();
    const log = (e: Omit<AuditEvent, 'correlationId' | 'userId'>) =>
      audit(this.logger, { correlationId, userId: user.id, ...e });

    // A retry of a deletion that already removed the data: finish the rest.
    if (user.deletedAt) {
      log({ event: 'account.deletion_requested', reason: 'retry' });
      const status = await this.finish(user.id, user.supabaseId, correlationId);
      return { status, reference: correlationId };
    }

    log({ event: 'account.deletion_requested' });
    try {
      assertRecentSignIn(accessToken);
      await this.assertOwnsNoOrganization(user.id);
      await this.assertAppleRevocable(user.id, supabaseUser, log);
    } catch (e) {
      const reason =
        ((e as ConflictException).getResponse?.() as { code?: string })?.code ??
        'check_failed';
      log({ event: 'account.deletion_blocked', reason: reason.toLowerCase() });
      throw e;
    }

    let openedShiftIds: string[];
    try {
      ({ openedShiftIds } = await this.anonymize(user.id));
    } catch (e) {
      if (e instanceof ConflictException) {
        log({
          event: 'account.deletion_blocked',
          reason: 'owns_organizations',
        });
      } else {
        log({ event: 'account.deletion_failed', reason: 'database' });
      }
      throw e;
    }
    log({
      event: 'account.deletion_started',
      detail: { shiftsOpened: openedShiftIds.length },
    });

    // Never throws; a failed email is logged.
    void this.notifications.openedByAccountDeletion(openedShiftIds);

    const status = await this.finish(user.id, user.supabaseId, correlationId);
    return { status, reference: correlationId };
  }

  /** Finish deletions whose external steps failed earlier. Runs on a timer. */
  async resumePending() {
    const pending = await this.prisma.user.findMany({
      where: {
        deletedAt: { not: null },
        OR: [{ authDeletedAt: null }, { appleCredential: { isNot: null } }],
      },
      select: { id: true, supabaseId: true },
      take: 50,
    });
    for (const u of pending) {
      await this.finish(u.id, u.supabaseId, randomUUID()).catch((e: Error) => {
        this.logger.error(`account: resume failed user=${u.id}: ${e.message}`);
        this.events.record({
          action: 'BACKGROUND_JOB_FAILED',
          status: 'FAILURE',
          userId: u.id,
          errorCode: e.name.slice(0, 80),
          metadata: { job: 'account_deletion_sweep' },
        });
      });
    }
  }

  /** The organizations this person owns (either record of ownership). */
  ownedOrganizations(userId: string, db: Db = this.prisma) {
    return db.organization.findMany({
      where: {
        OR: [
          { ownerId: userId },
          { members: { some: { userId, role: 'owner' } } },
        ],
      },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    });
  }

  /** Admins of the org who could take it over: ownership goes to an admin. */
  private async eligibleNewOwners(orgId: string, ownerId: string) {
    const admins = await this.prisma.orgMember.findMany({
      where: { orgId, role: 'admin', userId: { not: ownerId } },
      select: { userId: true },
    });
    const users = await this.prisma.user.findMany({
      where: {
        id: { in: admins.map((a) => a.userId) },
        deletedAt: null,
        emailVerified: true,
      },
      select: { id: true, firstName: true, lastName: true },
      orderBy: { firstName: 'asc' },
    });
    return users.map((u) => ({
      userId: u.id,
      name: `${u.firstName} ${u.lastName}`.trim(),
    }));
  }

  private async assertOwnsNoOrganization(userId: string, db: Db = this.prisma) {
    const owned = await this.ownedOrganizations(userId, db);
    if (owned.length) {
      throw new ConflictException({
        code: 'OWNS_ORGANIZATIONS',
        message:
          'You own an organization. Transfer it to an admin or delete it before deleting your account.',
        organizations: owned,
      });
    }
  }

  /**
   * Apple requires revoking the app's Apple authorization on deletion. If
   * Apple is linked but no token is on file (they signed in with Apple
   * before tokens were kept), they must sign in with Apple again on iOS,
   * which stores one. Without Apple credentials configured we can't revoke
   * at all: that's logged, and deletion goes ahead.
   */
  private async assertAppleRevocable(
    userId: string,
    supabaseUser: SupabaseUser,
    log: (e: Omit<AuditEvent, 'correlationId' | 'userId'>) => void,
  ) {
    if (!appleIdentitySub(supabaseUser)) return;
    if (!this.apple.configured) {
      log({
        event: 'account.apple_revocation_skipped',
        reason: 'not_configured',
      });
      return;
    }
    if (!(await this.apple.hasCredential(userId))) {
      throw new ConflictException({
        code: 'APPLE_REAUTH_REQUIRED',
        message:
          'Sign in with Apple again in the NexShift iPhone app to confirm, then delete your account there.',
      });
    }
  }

  /** Step 2: the database part, all or nothing. Safe to repeat. */
  private async anonymize(
    userId: string,
  ): Promise<{ openedShiftIds: string[] }> {
    return this.prisma.$transaction(
      async (tx) => {
        // Serializes concurrent deletions (and ownership changes that
        // check this user) on this row.
        const rows = await tx.$queryRaw<{ deletedAt: Date | null }[]>`
          SELECT "deletedAt" FROM users WHERE id = ${userId} FOR UPDATE`;
        if (!rows.length) throw new NotFoundException('Account not found');
        if (rows[0].deletedAt) return { openedShiftIds: [] };

        // Ownership may have changed since the first check.
        await this.assertOwnsNoOrganization(userId, tx);

        const now = new Date();
        const upcoming = await tx.shift.findMany({
          where: {
            userId,
            startsAt: { gt: now },
            status: { not: 'cancelled' },
          },
          select: { id: true },
        });
        const openedShiftIds = upcoming.map((s) => s.id);

        await tx.shiftRequest.updateMany({
          where: {
            status: { in: OPEN_REQUEST_STATUSES },
            OR: [{ requesterId: userId }, { targetUserId: userId }],
          },
          data: { status: 'cancelled' },
        });
        await tx.shift.updateMany({
          where: { id: { in: openedShiftIds } },
          data: { userId: null, responseStatus: null, respondedAt: null },
        });

        await tx.orgMember.deleteMany({ where: { userId } });
        await tx.locationMember.deleteMany({ where: { userId } });
        await tx.memberPosition.deleteMany({ where: { userId } });
        await tx.availabilityWindow.deleteMany({ where: { userId } });
        await tx.unavailableDate.deleteMany({ where: { userId } });
        await tx.emailVerificationCode.deleteMany({ where: { userId } });
        await tx.passwordResetToken.deleteMany({ where: { userId } });
        // No more notifications to this person's phones.
        await tx.pushDevice.deleteMany({ where: { userId } });
        // Their AI conversations and messages (messages cascade). A chat
        // still answering waits on this row lock and then saves nothing
        // (AiConversationService.saveExchange).
        await tx.aiConversation.deleteMany({ where: { userId } });
        // Their app activity (what they viewed, when they opened the app)
        // goes with them. Business and auth events stay, by id only, like
        // the shifts and requests above (see transactions/ for retention).
        await tx.transactionEvent.deleteMany({
          where: { userId, category: 'ACTIVITY' },
        });
        await this.events.recordWithinTransaction(tx, {
          action: 'ACCOUNT_DELETED',
          userId,
          entityType: 'USER',
          entityId: userId,
          metadata: {
            shiftsOpened: openedShiftIds.length,
            reportedBy: 'SERVER',
          },
        });
        // The invites they accepted keep their history, not their address.
        await tx.memberRequest.updateMany({
          where: { acceptedByUserId: userId },
          data: { email: anonymizedEmail(userId) },
        });

        await tx.user.update({
          where: { id: userId },
          data: {
            ...ANONYMIZED_USER,
            email: anonymizedEmail(userId),
            deletedAt: now,
          },
        });
        return { openedShiftIds };
      },
      { timeout: 20_000 },
    );
  }

  /** Step 3: Apple and Supabase. Each is skipped once done, so retries are safe. */
  private async finish(
    userId: string,
    supabaseId: string,
    correlationId: string,
  ): Promise<DeletionStatus> {
    const log = (e: Omit<AuditEvent, 'correlationId' | 'userId'>) =>
      audit(this.logger, { correlationId, userId, ...e });
    let pending = false;

    try {
      if ((await this.apple.revokeForUser(userId)) === 'revoked') {
        log({ event: 'account.apple_revoked' });
      }
    } catch (e) {
      pending = true;
      const err = e as AppleApiError;
      log({
        event: 'account.deletion_failed',
        reason: 'apple_revocation',
        detail: {
          retryable: err.retryable ?? false,
          appleError: err.code ?? 'none',
        },
      });
    }

    const current = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { authDeletedAt: true },
    });
    if (current && !current.authDeletedAt) {
      let authDeleted = false;
      try {
        await this.supabase.deleteUser(supabaseId);
        authDeleted = true;
      } catch (e) {
        // Already gone (an earlier attempt got this far): that's success.
        if ((e as { status?: number }).status === 404) authDeleted = true;
        else {
          pending = true;
          log({
            event: 'account.deletion_failed',
            reason: 'auth_user_deletion',
          });
        }
      }
      if (authDeleted) {
        await this.prisma.user.update({
          where: { id: userId },
          data: {
            authDeletedAt: new Date(),
            supabaseId: deletedSupabaseId(userId),
          },
        });
        log({ event: 'account.auth_user_deleted' });
      }
    }

    if (!pending) log({ event: 'account.deletion_completed' });
    return pending ? 'pending' : 'completed';
  }
}

function providersOf(supabaseUser: SupabaseUser): string[] {
  const providers = (supabaseUser.app_metadata as { providers?: unknown })
    ?.providers;
  return Array.isArray(providers)
    ? providers.filter((p): p is string => typeof p === 'string')
    : [];
}
