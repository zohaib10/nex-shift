import { randomUUID } from 'crypto';
import type { User } from '@prisma/client';
import type { User as SupabaseUser } from '@supabase/supabase-js';
import type { ExpoPushMessage } from '../../src/push/expo-push-client';
import { tokenSignedIn } from '../../src/test-utils/tokens';
import { seedClinic, type Clinic } from './fixtures';
import {
  captureLogs,
  closePrisma,
  makeServices,
  settleNotifications,
  testPrisma,
} from './harness';

const newToken = () =>
  `ExponentPushToken[${randomUUID().replace(/-/g, '').slice(0, 22)}]`;

/** Push notifications on real Postgres, with only Expo's HTTP API faked. */
describe('Push notifications on real Postgres', () => {
  const db = testPrisma();
  let s: ReturnType<typeof makeServices>;
  let c: Clinic;
  let logs: ReturnType<typeof captureLogs>;
  /** Each person's phone, registered the way the app does. */
  const phone: Record<string, string> = {};

  beforeEach(async () => {
    logs = captureLogs();
    s = makeServices();
    c = await seedClinic(db);
    for (const u of [
      c.owner,
      c.admin,
      c.manager,
      c.staff,
      c.coworker,
      c.outsider,
    ]) {
      phone[u.id] = newToken();
      await s.push.register(u.id, phone[u.id], 'ios');
    }
  });
  afterEach(() => jest.restoreAllMocks());
  afterAll(async () => closePrisma());

  /** Everything sent to Expo in this test, flattened. */
  const sent = (): ExpoPushMessage[] =>
    s.expoSend.mock.calls.flatMap((call) => call[0]);
  const to = (u: User) => sent().filter((m) => m.to === phone[u.id]);

  describe('devices', () => {
    it('registering again refreshes, and a phone that changes account moves to the new user', async () => {
      const before = await db.pushDevice.findUniqueOrThrow({
        where: { token: phone[c.staff.id] },
      });
      await s.push.register(c.staff.id, phone[c.staff.id], 'ios');
      const again = await db.pushDevice.findUniqueOrThrow({
        where: { token: phone[c.staff.id] },
      });
      expect(again.id).toBe(before.id);
      expect(again.lastSeenAt.getTime()).toBeGreaterThanOrEqual(
        before.lastSeenAt.getTime(),
      );

      await s.push.register(c.coworker.id, phone[c.staff.id], 'ios');
      expect(
        (
          await db.pushDevice.findUniqueOrThrow({
            where: { token: phone[c.staff.id] },
          })
        ).userId,
      ).toBe(c.coworker.id);
      expect(
        await db.pushDevice.count({ where: { token: phone[c.staff.id] } }),
      ).toBe(1);
    });

    it('signing out removes only your own device', async () => {
      await s.push.unregister(c.coworker.id, phone[c.staff.id]); // not theirs
      expect(
        await db.pushDevice.count({ where: { token: phone[c.staff.id] } }),
      ).toBe(1);
      await s.push.unregister(c.staff.id, phone[c.staff.id]);
      expect(
        await db.pushDevice.count({ where: { token: phone[c.staff.id] } }),
      ).toBe(0);
    });

    it("signing out everywhere removes all of that person's phones and no one else's", async () => {
      const second = newToken();
      await s.push.register(c.staff.id, second, 'android');
      await s.push.unregisterAll(c.staff.id);
      expect(await db.pushDevice.count({ where: { userId: c.staff.id } })).toBe(
        0,
      );
      expect(
        await db.pushDevice.count({ where: { token: phone[c.coworker.id] } }),
      ).toBe(1);
      // Nothing more is sent to them.
      await s.notifications.swapProposed(c.requests.swapToStaff.id);
      expect(
        sent().filter((m) => m.to === phone[c.staff.id] || m.to === second),
      ).toHaveLength(0);
    });

    it('deleting an account removes its devices', async () => {
      await s.deletion.deleteAccount(
        c.staff,
        {
          id: c.staff.supabaseId,
          app_metadata: { providers: ['email'] },
          identities: [],
        } as unknown as SupabaseUser,
        tokenSignedIn(30),
        'DELETE',
      );
      await settleNotifications(s.openedSpy);
      expect(await db.pushDevice.count({ where: { userId: c.staff.id } })).toBe(
        0,
      );
      expect(
        (await db.user.findUniqueOrThrow({ where: { id: c.staff.id } }))
          .mutedPushCategories,
      ).toEqual([]);
    });

    it('a device Expo reports as unregistered is forgotten', async () => {
      s.expoSend.mockResolvedValueOnce([
        {
          status: 'error',
          message: 'gone',
          details: { error: 'DeviceNotRegistered' },
        },
      ]);
      await s.push.send([c.staff.id], 'schedule', {
        title: 't',
        body: 'b',
        url: '/schedule',
      });
      expect(
        await db.pushDevice.count({ where: { token: phone[c.staff.id] } }),
      ).toBe(0);
    });
  });

  describe('who gets what', () => {
    it('a published schedule reaches each assignee once, opening their schedule in that org', async () => {
      await s.notifications.published([
        c.shifts.futurePublished.id,
        c.shifts.coworkerFuture.id,
        c.shifts.past.id,
      ]);
      expect(to(c.staff)).toHaveLength(1);
      expect(to(c.staff)[0]).toMatchObject({
        title: `${c.org.name}: new schedule`,
        body: 'You have 1 new shift.',
        data: { url: '/schedule', userId: c.staff.id, orgId: c.org.id },
      });
      expect(to(c.coworker)).toHaveLength(1);
      expect(to(c.manager)).toHaveLength(0);
      expect(to(c.outsider)).toHaveLength(0);
    });

    it('a muted category is skipped; the email still goes', async () => {
      await s.auth.updatePreferences(c.staff, {
        mutedPushCategories: ['schedule'],
      });
      await s.notifications.published([c.shifts.futurePublished.id]);
      expect(to(c.staff)).toHaveLength(0);
      expect(s.email.send).toHaveBeenCalledWith(
        expect.objectContaining({ to: c.staff.email }),
      );
      // Other categories still arrive.
      await s.notifications.swapProposed(c.requests.swapToStaff.id);
      expect(to(c.staff)).toHaveLength(1);
    });

    it('a shift change reaches the assignee', async () => {
      const shift = await s.notifications.load(c.shifts.futurePublished.id);
      await s.notifications.changed('cancelled', shift!);
      expect(to(c.staff)).toEqual([
        expect.objectContaining({
          title: 'Shift cancelled',
          data: { url: '/schedule', userId: c.staff.id, orgId: c.org.id },
        }),
      ]);
    });

    it("a new request reaches the location's managers, not the requester", async () => {
      await s.notifications.requestSubmitted(c.requests.staffTimeOff.id);
      expect(to(c.manager)).toEqual([
        expect.objectContaining({
          title: 'Request to approve',
          data: { url: '/requests', userId: c.manager.id, orgId: c.org.id },
        }),
      ]);
      expect(to(c.staff)).toHaveLength(0);
      expect(to(c.owner)).toHaveLength(0); // the location has a manager, so admins aren't asked
    });

    it('a swap proposal reaches the coworker; their agreement reaches the requester', async () => {
      await s.notifications.swapProposed(c.requests.swapToStaff.id);
      expect(to(c.staff)).toEqual([
        expect.objectContaining({
          title: 'Swap request',
          data: { url: '/requests', userId: c.staff.id, orgId: c.org.id },
        }),
      ]);
      await s.notifications.swapAgreed(c.requests.swapToStaff.id);
      expect(to(c.coworker)).toEqual([
        expect.objectContaining({ title: 'Swap agreed' }),
      ]);
    });

    it('an answered request reaches the requester', async () => {
      await s.notifications.requestAnswered(
        c.requests.staffTimeOff.id,
        'approved',
        'Mia Lee',
      );
      expect(to(c.staff)).toEqual([
        expect.objectContaining({
          title: 'Request approved',
          body: 'Mia Lee approved your request for time off.',
        }),
      ]);
    });

    it('a declined shift reaches the managers', async () => {
      await s.notifications.declined(c.shifts.futurePublished.id, c.staff);
      expect(to(c.manager)).toEqual([
        expect.objectContaining({
          title: 'Shift needs cover',
          data: { url: '/schedule', userId: c.manager.id, orgId: c.org.id },
        }),
      ]);
    });

    it('a deleted account gets nothing, even with a device row left behind', async () => {
      await db.user.update({
        where: { id: c.staff.id },
        data: {
          deletedAt: new Date(),
          authDeletedAt: new Date(),
          supabaseId: `deleted:${c.staff.id}`,
        },
      });
      await s.notifications.swapProposed(c.requests.swapToStaff.id);
      expect(to(c.staff)).toHaveLength(0);
    });

    it('never logs a whole token', async () => {
      await s.notifications.published([c.shifts.futurePublished.id]);
      expect(JSON.stringify(logs.logged)).not.toContain(phone[c.staff.id]);
    });
  });
});
