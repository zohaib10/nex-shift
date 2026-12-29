import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import type { User } from '@prisma/client';
import type { User as SupabaseUser } from '@supabase/supabase-js';
import type { PrismaService } from '../prisma/prisma.service';
import type { SupabaseService } from '../supabase/supabase.service';
import type { AppleService } from '../apple/apple.service';
import type { ShiftNotificationsService } from '../shifts/shift-notifications.service';
import { AppleApiError } from '../apple/apple-client';
import { tokenSignedIn } from '../test-utils/tokens';
import { AccountDeletionService } from './account-deletion.service';
import { fakeTransactions } from '../test-utils/transactions';

const EMAIL = 'jane@clinic.com';
const FRESH = tokenSignedIn(60);

function makeUser(over: Partial<User> = {}): User {
  return {
    id: 'u1',
    supabaseId: 'sb1',
    firstName: 'Jane',
    lastName: 'Doe',
    email: EMAIL,
    phoneNumber: '555',
    emailVerified: true,
    phoneVerified: false,
    niaOnboarding: null,
    hiddenDashboardCards: [],
    mutedPushCategories: [],
    availabilitySetAt: null,
    deletedAt: null,
    authDeletedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...over,
  };
}

const supabaseUserWith = (...providers: string[]) =>
  ({
    id: 'sb1',
    app_metadata: { providers },
    identities: providers.map((p) => ({
      provider: p,
      id: `${p}-id`,
      identity_data: { sub: `${p}-sub` },
    })),
  }) as unknown as SupabaseUser;

interface Options {
  owned?: { id: string; name: string }[];
  /** deletedAt seen under the row lock (another request got there first). */
  lockedDeletedAt?: Date | null;
  upcoming?: string[];
  appleConfigured?: boolean;
  hasAppleCredential?: boolean;
  authDeletedAt?: Date | null;
}

function setup(o: Options = {}) {
  const deleteMany = () => jest.fn().mockResolvedValue({ count: 1 });
  const db = {
    $queryRaw: jest
      .fn()
      .mockResolvedValue([{ deletedAt: o.lockedDeletedAt ?? null }]),
    $transaction: jest.fn(),
    organization: { findMany: jest.fn().mockResolvedValue(o.owned ?? []) },
    orgMember: {
      deleteMany: deleteMany(),
      findMany: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(0),
    },
    locationMember: { deleteMany: deleteMany() },
    memberPosition: { deleteMany: deleteMany() },
    availabilityWindow: { deleteMany: deleteMany() },
    unavailableDate: { deleteMany: deleteMany() },
    emailVerificationCode: { deleteMany: deleteMany() },
    passwordResetToken: { deleteMany: deleteMany() },
    pushDevice: { deleteMany: deleteMany() },
    aiConversation: { deleteMany: deleteMany() },
    transactionEvent: { deleteMany: deleteMany() },
    shift: {
      findMany: jest
        .fn()
        .mockResolvedValue((o.upcoming ?? []).map((id) => ({ id }))),
      updateMany: jest.fn(),
    },
    shiftRequest: { updateMany: jest.fn() },
    memberRequest: { updateMany: jest.fn() },
    user: {
      update: jest.fn(),
      findUnique: jest
        .fn()
        .mockResolvedValue({ authDeletedAt: o.authDeletedAt ?? null }),
      findMany: jest.fn().mockResolvedValue([]),
    },
  };
  db.$transaction.mockImplementation((fn: (tx: typeof db) => unknown) =>
    fn(db),
  );
  const supabase = { deleteUser: jest.fn().mockResolvedValue(undefined) };
  const apple = {
    configured: o.appleConfigured ?? true,
    hasCredential: jest.fn().mockResolvedValue(o.hasAppleCredential ?? false),
    revokeForUser: jest
      .fn()
      .mockResolvedValue(o.hasAppleCredential ? 'revoked' : 'none'),
  };
  const notifications = {
    openedByAccountDeletion: jest.fn().mockResolvedValue(undefined),
  };
  const service = new AccountDeletionService(
    db as unknown as PrismaService,
    supabase as unknown as SupabaseService,
    apple as unknown as AppleService,
    notifications as unknown as ShiftNotificationsService,
    fakeTransactions(),
  );
  return { service, db, supabase, apple, notifications };
}

const codeOf = (e: unknown) =>
  ((e as ConflictException).getResponse() as { code?: string }).code;

describe('AccountDeletionService', () => {
  let logged: unknown[];
  beforeEach(() => {
    logged = [];
    const capture = (m: unknown) => {
      logged.push(m);
    };
    jest.spyOn(Logger.prototype, 'log').mockImplementation(capture);
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(capture);
    jest.spyOn(Logger.prototype, 'error').mockImplementation(capture);
  });
  afterEach(() => jest.restoreAllMocks());

  const events = () =>
    logged
      .filter((m): m is { event: string } => typeof m === 'object' && !!m)
      .map((m) => m.event);

  describe('standard deletion', () => {
    it.each([
      ['email/password', ['email']],
      ['Google', ['google']],
    ])(
      '%s user: anonymizes, removes access, deletes the auth user',
      async (_, providers) => {
        const { service, db, supabase, apple } = setup({
          upcoming: ['s1', 's2'],
        });
        const result = await service.deleteAccount(
          makeUser(),
          supabaseUserWith(...providers),
          FRESH,
          'DELETE',
        );

        expect(result.status).toBe('completed');
        expect(result.reference).toEqual(expect.any(String));
        const anonymized = (db.user.update.mock.calls as unknown[][])[0][0] as {
          data: Record<string, unknown>;
        };
        expect(anonymized.data).toMatchObject({
          firstName: 'Deleted',
          lastName: 'User',
          phoneNumber: '',
          email: 'deleted-u1@deleted.invalid',
          deletedAt: expect.any(Date) as Date,
        });
        for (const model of [
          db.orgMember,
          db.locationMember,
          db.memberPosition,
          db.availabilityWindow,
          db.unavailableDate,
          db.emailVerificationCode,
          db.passwordResetToken,
          db.aiConversation,
        ]) {
          expect(model.deleteMany).toHaveBeenCalledWith({
            where: { userId: 'u1' },
          });
        }
        expect(supabase.deleteUser).toHaveBeenCalledWith('sb1');
        expect(db.user.update).toHaveBeenLastCalledWith({
          where: { id: 'u1' },
          data: {
            authDeletedAt: expect.any(Date) as Date,
            supabaseId: 'deleted:u1',
          },
        });
        expect(apple.revokeForUser).toHaveBeenCalledWith('u1');
        expect(events()).toEqual([
          'account.deletion_requested',
          'account.deletion_started',
          'account.auth_user_deleted',
          'account.deletion_completed',
        ]);
      },
    );

    it('Apple user: revokes Apple before deleting the auth user', async () => {
      const { service, supabase, apple } = setup({ hasAppleCredential: true });
      const result = await service.deleteAccount(
        makeUser(),
        supabaseUserWith('apple'),
        FRESH,
        'DELETE',
      );
      expect(result.status).toBe('completed');
      expect(apple.revokeForUser.mock.invocationCallOrder[0]).toBeLessThan(
        supabase.deleteUser.mock.invocationCallOrder[0],
      );
      expect(events()).toContain('account.apple_revoked');
    });

    it('user with email, Google and Apple linked: one deletion covers all', async () => {
      const { service, supabase, apple } = setup({ hasAppleCredential: true });
      const result = await service.deleteAccount(
        makeUser(),
        supabaseUserWith('email', 'google', 'apple'),
        FRESH,
        'DELETE',
      );
      expect(result.status).toBe('completed');
      expect(apple.revokeForUser).toHaveBeenCalledTimes(1);
      expect(supabase.deleteUser).toHaveBeenCalledTimes(1);
    });

    it('unassigns upcoming shifts, cancels open requests, keeps the past', async () => {
      const { service, db, notifications } = setup({ upcoming: ['s1', 's2'] });
      await service.deleteAccount(
        makeUser(),
        supabaseUserWith('email'),
        FRESH,
        'DELETE',
      );

      const shiftQuery = (
        db.shift.findMany.mock.calls as unknown[][]
      )[0][0] as {
        where: { startsAt: { gt: Date }; status: unknown };
      };
      expect(shiftQuery.where.startsAt.gt).toBeInstanceOf(Date);
      expect(shiftQuery.where.status).toEqual({ not: 'cancelled' });
      expect(db.shift.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ['s1', 's2'] } },
        data: { userId: null, responseStatus: null, respondedAt: null },
      });
      expect(db.shiftRequest.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({ data: { status: 'cancelled' } }),
      );
      // Only memberships of this user are removed; nothing org-wide.
      expect(db.organization.findMany).not.toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            id: expect.anything() as unknown,
          }) as unknown,
        }),
      );
      expect(notifications.openedByAccountDeletion).toHaveBeenCalledWith([
        's1',
        's2',
      ]);
    });

    it('anonymizes the email on invites they accepted', async () => {
      const { service, db } = setup();
      await service.deleteAccount(
        makeUser(),
        supabaseUserWith('email'),
        FRESH,
        'DELETE',
      );
      expect(db.memberRequest.updateMany).toHaveBeenCalledWith({
        where: { acceptedByUserId: 'u1' },
        data: { email: 'deleted-u1@deleted.invalid' },
      });
    });

    it('never logs the email, names or token', async () => {
      const { service } = setup();
      await service.deleteAccount(
        makeUser(),
        supabaseUserWith('email'),
        FRESH,
        'DELETE',
      );
      const text = JSON.stringify(logged);
      expect(text).not.toContain(EMAIL);
      expect(text).not.toContain('Jane');
      expect(text).not.toContain(FRESH);
    });
  });

  describe('organization scenarios', () => {
    it('blocks a sole owner, listing the organizations, and changes nothing', async () => {
      const owned = [{ id: 'o1', name: 'North Clinic' }];
      const { service, db, supabase } = setup({ owned });
      const err = await service
        .deleteAccount(makeUser(), supabaseUserWith('email'), FRESH, 'DELETE')
        .catch((e: unknown) => e);
      expect(err).toBeInstanceOf(ConflictException);
      expect(codeOf(err)).toBe('OWNS_ORGANIZATIONS');
      expect(
        ((err as ConflictException).getResponse() as { organizations: unknown })
          .organizations,
      ).toEqual(owned);
      expect(db.$transaction).not.toHaveBeenCalled();
      expect(supabase.deleteUser).not.toHaveBeenCalled();
      expect(events()).toContain('account.deletion_blocked');
    });

    it('blocks an owner of several organizations', async () => {
      const owned = [
        { id: 'o1', name: 'A' },
        { id: 'o2', name: 'B' },
      ];
      const { service } = setup({ owned });
      const err = await service
        .deleteAccount(makeUser(), supabaseUserWith('email'), FRESH, 'DELETE')
        .catch((e: unknown) => e);
      expect(
        (
          (err as ConflictException).getResponse() as {
            organizations: unknown[];
          }
        ).organizations,
      ).toHaveLength(2);
    });

    it('preview lists owned organizations with the admins who could take over', async () => {
      const { service, db } = setup({ owned: [{ id: 'o1', name: 'North' }] });
      db.orgMember.findMany.mockResolvedValue([{ userId: 'a1' }]);
      db.user.findMany.mockResolvedValue([
        { id: 'a1', firstName: 'Ann', lastName: 'Lee' },
      ]);
      db.orgMember.count.mockResolvedValue(3);
      const preview = await service.preview(
        makeUser(),
        supabaseUserWith('email'),
        FRESH,
      );
      expect(preview).toMatchObject({
        reauthRequired: false,
        memberships: 3,
        ownedOrganizations: [
          {
            id: 'o1',
            name: 'North',
            eligibleNewOwners: [{ userId: 'a1', name: 'Ann Lee' }],
          },
        ],
      });
      expect(db.orgMember.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { orgId: 'o1', role: 'admin', userId: { not: 'u1' } },
        }),
      );
    });
  });

  describe('security and failures', () => {
    it('requires the typed confirmation', async () => {
      const { service, db } = setup();
      await expect(
        service.deleteAccount(
          makeUser(),
          supabaseUserWith('email'),
          FRESH,
          'delete',
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(db.$transaction).not.toHaveBeenCalled();
    });

    it('requires a recent sign-in', async () => {
      const { service, db } = setup();
      const err = await service
        .deleteAccount(
          makeUser(),
          supabaseUserWith('email'),
          tokenSignedIn(30 * 60),
          'DELETE',
        )
        .catch((e: unknown) => e);
      expect(err).toBeInstanceOf(ForbiddenException);
      expect(codeOf(err)).toBe('REAUTH_REQUIRED');
      expect(db.$transaction).not.toHaveBeenCalled();
    });

    it('asks an Apple user with no stored token to sign in with Apple again', async () => {
      const { service, db } = setup({ hasAppleCredential: false });
      const err = await service
        .deleteAccount(makeUser(), supabaseUserWith('apple'), FRESH, 'DELETE')
        .catch((e: unknown) => e);
      expect(codeOf(err)).toBe('APPLE_REAUTH_REQUIRED');
      expect(db.$transaction).not.toHaveBeenCalled();
    });

    it('goes ahead without Apple credentials configured, and logs the skip', async () => {
      const { service } = setup({ appleConfigured: false });
      const result = await service.deleteAccount(
        makeUser(),
        supabaseUserWith('apple'),
        FRESH,
        'DELETE',
      );
      expect(result.status).toBe('completed');
      expect(events()).toContain('account.apple_revocation_skipped');
    });

    it('a duplicate or concurrent request does not anonymize twice', async () => {
      const { service, db, notifications } = setup({
        lockedDeletedAt: new Date(),
      });
      const result = await service.deleteAccount(
        makeUser(),
        supabaseUserWith('email'),
        FRESH,
        'DELETE',
      );
      expect(result.status).toBe('completed');
      expect(db.shift.updateMany).not.toHaveBeenCalled();
      expect(db.orgMember.deleteMany).not.toHaveBeenCalled();
      expect(notifications.openedByAccountDeletion).toHaveBeenCalledWith([]);
    });

    it('re-checks ownership under the lock (a race with a transfer)', async () => {
      const { service, db } = setup();
      db.organization.findMany
        .mockResolvedValueOnce([]) // first check
        .mockResolvedValueOnce([{ id: 'o1', name: 'X' }]); // inside the transaction
      const err = await service
        .deleteAccount(makeUser(), supabaseUserWith('email'), FRESH, 'DELETE')
        .catch((e: unknown) => e);
      expect(codeOf(err)).toBe('OWNS_ORGANIZATIONS');
      expect(db.user.update).not.toHaveBeenCalled();
    });

    it('a database failure changes nothing outside it', async () => {
      const { service, db, supabase, apple } = setup();
      db.$transaction.mockRejectedValue(new Error('deadlock'));
      await expect(
        service.deleteAccount(
          makeUser(),
          supabaseUserWith('email'),
          FRESH,
          'DELETE',
        ),
      ).rejects.toThrow('deadlock');
      expect(supabase.deleteUser).not.toHaveBeenCalled();
      expect(apple.revokeForUser).not.toHaveBeenCalled();
      expect(events()).toContain('account.deletion_failed');
    });

    it('a Supabase failure leaves it pending; a retry finishes without redoing the data', async () => {
      const first = setup();
      first.supabase.deleteUser.mockRejectedValue(
        Object.assign(new Error('timeout'), { status: 500 }),
      );
      const result = await first.service.deleteAccount(
        makeUser(),
        supabaseUserWith('email'),
        FRESH,
        'DELETE',
      );
      expect(result.status).toBe('pending');
      expect(first.db.user.update).toHaveBeenCalledTimes(1); // anonymized, not marked auth-deleted

      const retry = setup();
      const pendingUser = makeUser({
        deletedAt: new Date(),
        email: 'deleted-u1@deleted.invalid',
      });
      // A stale token is fine for the retry: the checks already passed.
      const again = await retry.service.deleteAccount(
        pendingUser,
        supabaseUserWith('email'),
        tokenSignedIn(3600),
        'DELETE',
      );
      expect(again.status).toBe('completed');
      expect(retry.db.$transaction).not.toHaveBeenCalled();
      expect(retry.supabase.deleteUser).toHaveBeenCalledWith('sb1');
    });

    it('treats an auth user that is already gone (404) as deleted', async () => {
      const { service, supabase, db } = setup();
      supabase.deleteUser.mockRejectedValue(
        Object.assign(new Error('not found'), { status: 404 }),
      );
      const result = await service.deleteAccount(
        makeUser({ deletedAt: new Date() }),
        supabaseUserWith('email'),
        FRESH,
        'DELETE',
      );
      expect(result.status).toBe('completed');
      expect(db.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            supabaseId: 'deleted:u1',
          }) as unknown,
        }),
      );
    });

    it('an Apple failure leaves it pending but still deletes the auth user', async () => {
      const { service, apple, supabase } = setup({ hasAppleCredential: true });
      apple.revokeForUser.mockRejectedValue(new AppleApiError('down', true));
      const result = await service.deleteAccount(
        makeUser(),
        supabaseUserWith('apple'),
        FRESH,
        'DELETE',
      );
      expect(result.status).toBe('pending');
      expect(supabase.deleteUser).toHaveBeenCalled();
      expect(events()).toContain('account.deletion_failed');
      expect(events()).not.toContain('account.deletion_completed');
    });

    it('skips the auth step once done, so retries only redo what failed', async () => {
      const { service, supabase } = setup({ authDeletedAt: new Date() });
      const result = await service.deleteAccount(
        makeUser({ deletedAt: new Date() }),
        supabaseUserWith('apple'),
        FRESH,
        'DELETE',
      );
      expect(result.status).toBe('completed');
      expect(supabase.deleteUser).not.toHaveBeenCalled();
    });

    it('the sweep resumes pending deletions', async () => {
      const { service, db, supabase } = setup();
      db.user.findMany.mockResolvedValue([
        { id: 'u1', supabaseId: 'sb1' },
        { id: 'u2', supabaseId: 'sb2' },
      ]);
      await service.resumePending();
      expect(supabase.deleteUser).toHaveBeenCalledWith('sb1');
      expect(supabase.deleteUser).toHaveBeenCalledWith('sb2');
    });
  });
});
