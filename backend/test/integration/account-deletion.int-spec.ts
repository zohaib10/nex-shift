import {
  ConflictException,
  UnauthorizedException,
  type ExecutionContext,
} from '@nestjs/common';
import type { User } from '@prisma/client';
import type { User as SupabaseUser } from '@supabase/supabase-js';
import { AppleClient, AppleApiError } from '../../src/apple/apple-client';
import {
  ALLOW_DELETION_PENDING_KEY,
  ALLOW_UNSYNCED_KEY,
} from '../../src/auth/auth.decorators';
import type { AuthedRequest } from '../../src/auth/authed-request';
import { tokenSignedIn } from '../../src/test-utils/tokens';
import { seedClinic, snapshotExcept, type Clinic } from './fixtures';
import {
  captureLogs,
  closePrisma,
  makeServices,
  settleNotifications,
  testPrisma,
} from './harness';

const FRESH = () => tokenSignedIn(30);

const supabaseUserFor = (u: User, providers = ['email']) =>
  ({
    id: u.supabaseId,
    email: u.email,
    email_confirmed_at: new Date().toISOString(),
    app_metadata: { providers },
    user_metadata: {},
    identities: providers.map((p) => ({
      provider: p,
      id: `${p}-${u.id}`,
      identity_data: { sub: `${p}-${u.id}` },
    })),
  }) as unknown as SupabaseUser;

/** A request through the real AuthGuard, with Supabase's getUser answering for the token. */
function guardContext(flags: Record<string, boolean> = {}) {
  const req = {
    headers: { authorization: 'Bearer previously-issued-token' },
  } as unknown as AuthedRequest;
  const handler = () => undefined;
  for (const [k, v] of Object.entries(flags))
    Reflect.defineMetadata(k, v, handler);
  const ctx = {
    getHandler: () => handler,
    getClass: () => class {},
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
  return { ctx, req };
}

/** How many times a mock was called with `id` as its first argument. */
const callsFor = (fn: jest.Mock, id: string) =>
  fn.mock.calls.filter((call: unknown[]) => call[0] === id).length;

describe('Account deletion on real Postgres', () => {
  const db = testPrisma();
  let s: ReturnType<typeof makeServices>;
  let logs: ReturnType<typeof captureLogs>;
  let c: Clinic;

  beforeEach(async () => {
    logs = captureLogs();
    s = makeServices();
    c = await seedClinic(db);
  });
  afterEach(() => jest.restoreAllMocks());
  afterAll(async () => closePrisma());

  async function deleteStaff(user: User = c.staff) {
    const result = await s.deletion.deleteAccount(
      user,
      supabaseUserFor(c.staff),
      FRESH(),
      'DELETE',
    );
    await settleNotifications(s.openedSpy);
    return result;
  }

  describe('a member deletes their account', () => {
    it('anonymizes the user and removes their personal data', async () => {
      const result = await deleteStaff();
      expect(result.status).toBe('completed');

      const u = await db.user.findUniqueOrThrow({ where: { id: c.staff.id } });
      expect(u).toMatchObject({
        firstName: 'Deleted',
        lastName: 'User',
        email: `deleted-${c.staff.id}@deleted.invalid`,
        phoneNumber: '',
        emailVerified: false,
        hiddenDashboardCards: [],
        availabilitySetAt: null,
        supabaseId: `deleted:${c.staff.id}`,
      });
      expect(u.deletedAt).toBeInstanceOf(Date);
      expect(u.authDeletedAt).toBeInstanceOf(Date);
      expect(JSON.stringify(u)).not.toContain(c.staff.email);
      expect(JSON.stringify(u)).not.toContain('Sam');

      const where = { userId: c.staff.id };
      expect(await db.availabilityWindow.count({ where })).toBe(0);
      expect(await db.unavailableDate.count({ where })).toBe(0);
      expect(await db.emailVerificationCode.count({ where })).toBe(0);
      expect(await db.passwordResetToken.count({ where })).toBe(0);
      expect(await db.memberPosition.count({ where })).toBe(0);
      expect(s.supabase.deleteUser).toHaveBeenCalledWith(c.staff.supabaseId);
    });

    it('removes org and location memberships', async () => {
      await deleteStaff();
      expect(await db.orgMember.count({ where: { userId: c.staff.id } })).toBe(
        0,
      );
      expect(
        await db.locationMember.count({ where: { userId: c.staff.id } }),
      ).toBe(0);
    });

    it('unassigns future shifts and emails the location manager once', async () => {
      await deleteStaff();
      for (const sh of [c.shifts.futurePublished, c.shifts.futureDraft]) {
        const after = await db.shift.findUniqueOrThrow({
          where: { id: sh.id },
        });
        expect(after.userId).toBeNull();
        expect(after.status).toBe(sh.status); // still published / draft, now open
      }
      // Only published shifts are worth an email; one email for the location.
      expect(s.email.send).toHaveBeenCalledTimes(1);
      const sent = (s.email.send.mock.calls as unknown[][])[0][0] as {
        to: string;
        subject: string;
        text: string;
      };
      expect(sent.to).toBe(c.manager.email);
      expect(sent.subject).toContain('1 shift');
      expect(sent.text).not.toContain('Sam');
    });

    it('keeps past and in-progress shifts, cancelled ones, and who created shifts', async () => {
      await deleteStaff();
      for (const sh of [
        c.shifts.past,
        c.shifts.inProgress,
        c.shifts.futureCancelled,
      ]) {
        const after = await db.shift.findUniqueOrThrow({
          where: { id: sh.id },
        });
        expect(after.userId).toBe(c.staff.id); // shown as "Deleted User"
        expect(after.startsAt).toEqual(sh.startsAt);
        expect(after.status).toBe(sh.status);
      }
      const created = await db.shift.findUniqueOrThrow({
        where: { id: c.createdByStaff.id },
      });
      expect(created.createdById).toBe(c.staff.id);
      const history = await db.shift.findUniqueOrThrow({
        where: { id: c.shifts.past.id },
        include: { user: true },
      });
      expect(`${history.user?.firstName} ${history.user?.lastName}`).toBe(
        'Deleted User',
      );
    });

    it('cancels open requests and swaps involving them, keeps decided history', async () => {
      await deleteStaff();
      const status = async (id: string) =>
        (await db.shiftRequest.findUniqueOrThrow({ where: { id } })).status;
      expect(await status(c.requests.staffTimeOff.id)).toBe('cancelled');
      expect(await status(c.requests.swapToStaff.id)).toBe('cancelled');
      expect(await status(c.requests.staffHistory.id)).toBe('approved');
      expect(await status(c.requests.unrelated.id)).toBe('pending');
    });

    it("anonymizes invites they accepted; keeps the org's pending invite to that address", async () => {
      await deleteStaff();
      const accepted = await db.memberRequest.findUniqueOrThrow({
        where: { id: c.invites.acceptedByStaff.id },
      });
      expect(accepted.email).toBe(`deleted-${c.staff.id}@deleted.invalid`);
      expect(accepted.acceptedByUserId).toBe(c.staff.id);
      const pending = await db.memberRequest.findUniqueOrThrow({
        where: { id: c.invites.pendingToStaff.id },
      });
      expect(pending.email).toBe(c.staff.email);
    });

    it('leaves every other user, organization and record exactly as it was', async () => {
      const before = await snapshotExcept(db, c.staff.id);
      await deleteStaff();
      expect(
        await snapshotExcept(db, c.staff.id, before.theirShiftIds),
      ).toEqual(before);
    });

    it('frees the email for a new sign-up', async () => {
      await deleteStaff();
      expect(
        await db.user.findUnique({ where: { email: c.staff.email } }),
      ).toBeNull();
    });

    it('logs the audit trail without personal data', async () => {
      await deleteStaff();
      expect(logs.events()).toEqual([
        'account.deletion_requested',
        'account.deletion_started',
        'account.auth_user_deleted',
        'account.deletion_completed',
      ]);
      const text = JSON.stringify(logs.logged);
      expect(text).not.toContain(c.staff.email);
      expect(text).not.toContain(c.manager.email);
    });
  });

  describe('owners', () => {
    it('blocks an owner and changes nothing at all', async () => {
      const before = await snapshotExcept(
        db,
        '00000000-0000-0000-0000-000000000000',
      );
      const err = await s.deletion
        .deleteAccount(c.owner, supabaseUserFor(c.owner), FRESH(), 'DELETE')
        .catch((e: unknown) => e);
      expect(err).toBeInstanceOf(ConflictException);
      expect((err as ConflictException).getResponse()).toMatchObject({
        code: 'OWNS_ORGANIZATIONS',
        organizations: [{ id: c.org.id, name: c.org.name }],
      });
      expect(
        await snapshotExcept(db, '00000000-0000-0000-0000-000000000000'),
      ).toEqual(before);
      expect(s.supabase.deleteUser).not.toHaveBeenCalled();
    });

    it("preview offers the org's admins as new owners", async () => {
      const preview = await s.deletion.preview(
        c.owner,
        supabaseUserFor(c.owner),
        FRESH(),
      );
      expect(preview.ownedOrganizations).toEqual([
        {
          id: c.org.id,
          name: c.org.name,
          eligibleNewOwners: [{ userId: c.admin.id, name: `Adam ${c.tag}` }],
        },
      ]);
    });
  });

  describe('failures and retries', () => {
    it('rolls back the whole transaction when a step fails', async () => {
      // Fail the last statement of the transaction (anonymizing the user row).
      await db.$executeRawUnsafe(`
        CREATE OR REPLACE FUNCTION inttest_fail_anonymize() RETURNS trigger AS $$
        BEGIN
          IF NEW."firstName" = 'Deleted' AND NEW.id = '${c.staff.id}' THEN
            RAISE EXCEPTION 'injected failure';
          END IF;
          RETURN NEW;
        END $$ LANGUAGE plpgsql`);
      await db.$executeRawUnsafe(
        `CREATE TRIGGER inttest_fail_anonymize BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION inttest_fail_anonymize()`,
      );
      try {
        const before = await snapshotExcept(
          db,
          '00000000-0000-0000-0000-000000000000',
        );
        const staffBefore = await db.user.findUniqueOrThrow({
          where: { id: c.staff.id },
        });
        await expect(deleteStaff()).rejects.toThrow('injected failure');

        expect(
          await db.user.findUniqueOrThrow({ where: { id: c.staff.id } }),
        ).toEqual(staffBefore);
        // Everything deleted or changed earlier in the transaction is back.
        expect(
          await snapshotExcept(db, '00000000-0000-0000-0000-000000000000'),
        ).toEqual(before);
        expect(
          await db.orgMember.count({ where: { userId: c.staff.id } }),
        ).toBe(1);
        expect(
          await db.availabilityWindow.count({ where: { userId: c.staff.id } }),
        ).toBe(1);
        expect(
          (
            await db.shift.findUniqueOrThrow({
              where: { id: c.shifts.futurePublished.id },
            })
          ).userId,
        ).toBe(c.staff.id);
        expect(s.supabase.deleteUser).not.toHaveBeenCalled();
        expect(s.email.send).not.toHaveBeenCalled();
        expect(logs.events()).toContain('account.deletion_failed');
      } finally {
        await db.$executeRawUnsafe(
          'DROP TRIGGER IF EXISTS inttest_fail_anonymize ON users',
        );
        await db.$executeRawUnsafe(
          'DROP FUNCTION IF EXISTS inttest_fail_anonymize()',
        );
      }
    });

    it('a Supabase failure leaves it pending; the sweep finishes it', async () => {
      s.supabase.deleteUser.mockRejectedValueOnce(
        Object.assign(new Error('timeout'), { status: 500 }),
      );
      expect((await deleteStaff()).status).toBe('pending');

      let u = await db.user.findUniqueOrThrow({ where: { id: c.staff.id } });
      expect(u.deletedAt).toBeInstanceOf(Date);
      expect(u.authDeletedAt).toBeNull();
      expect(u.supabaseId).toBe(c.staff.supabaseId); // kept so the retry can delete it

      await s.deletion.resumePending();
      u = await db.user.findUniqueOrThrow({ where: { id: c.staff.id } });
      expect(u.authDeletedAt).toBeInstanceOf(Date);
      expect(u.supabaseId).toBe(`deleted:${c.staff.id}`);
      // Other tests may leave pending deletions the sweep also finishes; count this user's.
      expect(callsFor(s.supabase.deleteUser, c.staff.supabaseId)).toBe(2);

      // Nothing left to do for this user.
      s.supabase.deleteUser.mockClear();
      await s.deletion.resumePending();
      expect(s.supabase.deleteUser).not.toHaveBeenCalledWith(
        c.staff.supabaseId,
      );
    });

    it('a client retry of a pending deletion finishes it without redoing the data step', async () => {
      s.supabase.deleteUser.mockRejectedValueOnce(
        Object.assign(new Error('down'), { status: 503 }),
      );
      await deleteStaff();
      const pending = await db.user.findUniqueOrThrow({
        where: { id: c.staff.id },
      });
      const emailsSoFar = s.email.send.mock.calls.length;

      // Stale token: the retry doesn't need a fresh sign-in.
      const retry = await s.deletion.deleteAccount(
        pending,
        supabaseUserFor(c.staff),
        tokenSignedIn(3600),
        'DELETE',
      );
      expect(retry.status).toBe('completed');
      expect(s.email.send.mock.calls.length).toBe(emailsSoFar); // managers weren't emailed again
      expect(
        (await db.user.findUniqueOrThrow({ where: { id: c.staff.id } }))
          .authDeletedAt,
      ).toBeInstanceOf(Date);
    });

    it('Apple: stores the token encrypted, revokes it on deletion, retries a failed revoke', async () => {
      jest.spyOn(AppleClient.prototype, 'exchangeCode').mockResolvedValue({
        refreshToken: 'rt-plain-secret',
        sub: `apple-${c.staff.id}`,
      });
      const revoke = jest
        .spyOn(AppleClient.prototype, 'revokeRefreshToken')
        .mockRejectedValueOnce(new AppleApiError('Apple down', true))
        .mockResolvedValue();
      const appleUser = supabaseUserFor(c.staff, ['apple']);

      await s.apple.storeAuthorization(c.staff.id, appleUser, 'one-time-code');
      const stored = await db.appleCredential.findUniqueOrThrow({
        where: { userId: c.staff.id },
      });
      expect(stored.refreshToken).not.toContain('rt-plain-secret');
      expect(stored.appleSub).toBe(`apple-${c.staff.id}`);

      const result = await s.deletion.deleteAccount(
        c.staff,
        appleUser,
        FRESH(),
        'DELETE',
      );
      expect(result.status).toBe('pending');
      expect(
        await db.appleCredential.count({ where: { userId: c.staff.id } }),
      ).toBe(1); // kept for the retry
      expect(
        (await db.user.findUniqueOrThrow({ where: { id: c.staff.id } }))
          .authDeletedAt,
      ).toBeInstanceOf(Date);

      await s.deletion.resumePending();
      expect(revoke).toHaveBeenLastCalledWith('rt-plain-secret');
      expect(
        await db.appleCredential.count({ where: { userId: c.staff.id } }),
      ).toBe(0);
      expect(logs.events()).toContain('account.apple_revoked');
      expect(callsFor(s.supabase.deleteUser, c.staff.supabaseId)).toBe(1); // not repeated by the sweep
    });

    it('an Apple user with no stored token must sign in with Apple again', async () => {
      const err = await s.deletion
        .deleteAccount(
          c.staff,
          supabaseUserFor(c.staff, ['apple']),
          FRESH(),
          'DELETE',
        )
        .catch((e: unknown) => e);
      expect((err as ConflictException).getResponse()).toMatchObject({
        code: 'APPLE_REAUTH_REQUIRED',
      });
      expect(
        (await db.user.findUniqueOrThrow({ where: { id: c.staff.id } }))
          .deletedAt,
      ).toBeNull();
    });
  });

  describe('concurrency', () => {
    it('two simultaneous deletions anonymize once and email managers once', async () => {
      const results = await Promise.all([deleteStaff(), deleteStaff()]);
      expect(results.map((r) => r.status)).toEqual(['completed', 'completed']);
      const opened = s.openedSpy.mock.calls
        .map((call) => call[0].length)
        .sort();
      expect(opened).toEqual([0, 2]); // one run unassigned both shifts, the other found it done
      expect(s.email.send).toHaveBeenCalledTimes(1);
      expect(await db.orgMember.count({ where: { userId: c.staff.id } })).toBe(
        0,
      );
    });
  });

  describe('previously issued tokens', () => {
    it('a deleted user is refused everywhere while their JWT is still valid', async () => {
      s.getUser.mockResolvedValue({
        data: { user: supabaseUserFor(c.staff) },
        error: null,
      });

      // Before: the token works.
      await expect(s.guard.canActivate(guardContext().ctx)).resolves.toBe(true);

      // Leave the Supabase user in place (deletion pending) so the JWT still verifies.
      s.supabase.deleteUser.mockRejectedValueOnce(
        Object.assign(new Error('down'), { status: 500 }),
      );
      await deleteStaff();

      await expect(
        s.guard.canActivate(guardContext().ctx),
      ).rejects.toBeInstanceOf(UnauthorizedException);
      // No revival through /auth/sync, at the guard or in the service.
      await expect(
        s.guard.canActivate(guardContext({ [ALLOW_UNSYNCED_KEY]: true }).ctx),
      ).rejects.toBeInstanceOf(UnauthorizedException);
      await expect(
        s.auth.sync(supabaseUserFor(c.staff)),
      ).rejects.toBeInstanceOf(UnauthorizedException);
      // Only the deletion route itself, to finish.
      const { ctx, req } = guardContext({ [ALLOW_DELETION_PENDING_KEY]: true });
      await expect(s.guard.canActivate(ctx)).resolves.toBe(true);
      expect(req.user?.id).toBe(c.staff.id);
    });

    it('once the Supabase user is gone, the old JWT fails verification', async () => {
      await deleteStaff();
      s.getUser.mockResolvedValue({
        data: { user: null },
        error: Object.assign(new Error('User not found'), { status: 404 }),
      });
      await expect(
        s.guard.canActivate(guardContext({ [ALLOW_UNSYNCED_KEY]: true }).ctx),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });
  });
});
