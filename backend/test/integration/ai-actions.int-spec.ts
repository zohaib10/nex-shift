import {
  ConflictException,
  GoneException,
  NotFoundException,
} from '@nestjs/common';
import type { User } from '@prisma/client';
import type { User as SupabaseUser } from '@supabase/supabase-js';
import { addDays, dateKeyIn } from '../../src/common/zoned-time';
import { tokenSignedIn } from '../../src/test-utils/tokens';
import { ProposalBox } from '../../src/ai/actions/action';
import {
  makeAiServices,
  offeredChanges,
  runTool,
  turn,
  type AiServices,
} from './ai-harness';
import { seedClinic, type Clinic } from './fixtures';
import {
  captureLogs,
  closePrisma,
  settleNotifications,
  testPrisma,
} from './harness';

const TZ = 'America/New_York';
const inDays = (n: number) => addDays(dateKeyIn(new Date(), TZ), n);

describe('AI actions on real Postgres', () => {
  const db = testPrisma();
  let s: AiServices;
  let c: Clinic;

  beforeEach(async () => {
    captureLogs();
    s = makeAiServices();
    c = await seedClinic(db);
  });
  afterEach(() => jest.restoreAllMocks());
  afterAll(async () => closePrisma());

  const atLoc1 = () => ({ orgId: c.org.id, locationId: c.loc1.id });
  const shiftsAtLoc1 = () =>
    db.shift.count({ where: { locationId: c.loc1.id } });

  /** The manager asks for an open RN shift ten days out; returns the pending action. */
  async function proposeShift(user: User = c.manager) {
    const t = await turn(s, user.id, atLoc1(), {
      name: 'create_shift',
      input: { date: inDays(10), start: '09:00', end: '17:00', position: 'RN' },
    });
    return t;
  }

  it('proposes without writing, then runs once on confirm', async () => {
    const before = await shiftsAtLoc1();
    const t = await proposeShift();
    expect(t.output).toMatchObject({ status: 'awaiting_confirmation' });
    expect(t.saved.action).toMatchObject({ status: 'pending' });
    expect(t.saved.action!.summary).toMatch(
      /Create a draft shift on .*9:00 AM – 5:00 PM for RN, left open/,
    );
    expect(await shiftsAtLoc1()).toBe(before);

    const outcome = await s.actions.confirm(c.manager.id, t.saved.action!.id);
    expect(outcome.action.status).toBe('succeeded');
    expect(outcome.message!.content).toMatch(/^Done: I created a draft shift/);
    expect(await shiftsAtLoc1()).toBe(before + 1);

    const row = await db.aiAction.findUniqueOrThrow({
      where: { id: t.saved.action!.id },
    });
    const created = await db.shift.findUniqueOrThrow({
      where: { id: (row.result as { shiftId: string }).shiftId },
    });
    expect(created).toMatchObject({
      status: 'draft',
      userId: null,
      positionId: c.rn.id,
    });
    // The business event is the service's own, marked as the assistant's.
    const events = await db.outboxEvent.findMany({
      where: { payload: { path: ['entityId'], equals: created.id } },
    });
    expect(
      events.map((e) => e.payload as { action: string; source: string }),
    ).toEqual([
      expect.objectContaining({ action: 'SHIFT_CREATED', source: 'AI' }),
    ]);

    // A retry (double tap, lost response) gets the same outcome and changes nothing.
    const again = await s.actions.confirm(c.manager.id, t.saved.action!.id);
    expect(again.action.status).toBe('succeeded');
    expect(again.message).toBeNull();
    expect(await shiftsAtLoc1()).toBe(before + 1);

    // The result is in the conversation, after the proposal.
    const page = await s.conversations.messages(
      c.manager.id,
      t.conversation.id,
      {},
    );
    expect(page.messages.map((m) => m.content)).toEqual([
      expect.stringMatching(/^Done:/),
      expect.stringMatching(/^Create a draft shift/),
      'please',
    ]);
    expect(page.messages[1].action).toMatchObject({ status: 'succeeded' });
  });

  it('runs a change once when it is confirmed twice at the same time', async () => {
    const before = await shiftsAtLoc1();
    const t = await proposeShift();
    const results = await Promise.allSettled([
      s.actions.confirm(c.manager.id, t.saved.action!.id),
      s.actions.confirm(c.manager.id, t.saved.action!.id),
      s.actions.confirm(c.manager.id, t.saved.action!.id),
    ]);
    expect(await shiftsAtLoc1()).toBe(before + 1);
    const ran = results.filter(
      (r) => r.status === 'fulfilled' && r.value.message !== null,
    );
    expect(ran).toHaveLength(1);
    for (const r of results) {
      if (r.status === 'rejected')
        expect(r.reason).toBeInstanceOf(ConflictException);
    }
  });

  it('refuses an expired proposal', async () => {
    const before = await shiftsAtLoc1();
    const t = await proposeShift();
    await db.aiAction.update({
      where: { id: t.saved.action!.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await expect(
      s.actions.confirm(c.manager.id, t.saved.action!.id),
    ).rejects.toBeInstanceOf(GoneException);
    expect(
      (
        await db.aiAction.findUniqueOrThrow({
          where: { id: t.saved.action!.id },
        })
      ).status,
    ).toBe('expired');
    expect(await shiftsAtLoc1()).toBe(before);
  });

  it('checks access again on confirm: a demoted manager changes nothing', async () => {
    const before = await shiftsAtLoc1();
    const t = await proposeShift();
    await db.locationMember.updateMany({
      where: { userId: c.manager.id, locationId: c.loc1.id },
      data: { role: 'staff' },
    });
    const outcome = await s.actions.confirm(c.manager.id, t.saved.action!.id);
    expect(outcome.action.status).toBe('failed');
    expect(outcome.message!.content).toMatch(
      /didn’t go through: You can no longer make this change/,
    );
    expect(await shiftsAtLoc1()).toBe(before);
  });

  it("can't be confirmed by anyone else, and a cancelled change can't be confirmed", async () => {
    const t = await proposeShift();
    const id = t.saved.action!.id;
    await expect(s.actions.confirm(c.admin.id, id)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(s.actions.confirm(c.outsider.id, id)).rejects.toBeInstanceOf(
      NotFoundException,
    );

    const cancelled = await s.actions.cancel(c.manager.id, id);
    expect(cancelled.action.status).toBe('cancelled');
    expect(cancelled.message!.content).toMatch(/won’t make that change/);
    await expect(s.actions.confirm(c.manager.id, id)).rejects.toMatchObject({
      response: { code: 'AI_ACTION_CLOSED' },
    });
  });

  it('keeps one pending change per conversation', async () => {
    const first = await proposeShift();
    const second = await turn(
      s,
      c.manager.id,
      { conversationId: first.conversation.id },
      {
        name: 'create_shift',
        input: { date: inDays(11), start: '07:00', end: '15:00' },
      },
    );
    expect(
      (
        await db.aiAction.findUniqueOrThrow({
          where: { id: first.saved.action!.id },
        })
      ).status,
    ).toBe('cancelled');
    expect(second.saved.action!.status).toBe('pending');
    const prepared = await s.conversations.prepare(c.manager.id, {
      message: 'yes',
      conversationId: first.conversation.id,
    });
    expect(prepared.pendingAction?.id).toBe(second.saved.action!.id);
  });

  it('offers staff only their own changes, and asks when a name is ambiguous', async () => {
    const staff = await turn(s, c.staff.id, atLoc1(), null);
    const names = offeredChanges(staff.tools);
    expect(names).toEqual(
      expect.arrayContaining(['request_time_off', 'set_my_availability']),
    );
    for (const t of [
      'create_shift',
      'publish_schedule',
      'decide_request',
      'invite_employee',
    ]) {
      expect(names).not.toContain(t);
    }

    // A second "Sam" at the location: the manager must say which one.
    const other = await db.user.create({
      data: {
        supabaseId: `sb-${c.tag}-sam2`,
        firstName: 'Sam',
        lastName: 'Ortiz',
        email: `sam2-${c.tag}@example.com`,
        phoneNumber: '',
      },
    });
    await db.orgMember.create({
      data: { orgId: c.org.id, userId: other.id, role: 'member' },
    });
    await db.locationMember.create({
      data: { locationId: c.loc1.id, userId: other.id, role: 'staff' },
    });
    const t = await turn(s, c.manager.id, atLoc1(), {
      name: 'create_shift',
      input: { date: inDays(10), start: '09:00', end: '17:00', person: 'Sam' },
    });
    expect(t.output).toEqual({
      error: expect.stringMatching(
        /More than one person matches "Sam": .*Ask the person which one/,
      ) as unknown,
    });
    expect(t.proposal).toBeNull();
  });

  it('lets staff ask for time off on their own shift, and not on anyone else’s', async () => {
    const theirs = await turn(s, c.staff.id, atLoc1(), {
      name: 'request_time_off',
      input: { shiftId: c.shifts.coworkerFuture.id },
    });
    expect(theirs.output).toEqual({ error: 'Shift not found' });

    // It already has an open request: refused before the person is asked.
    const busy = await turn(s, c.staff.id, atLoc1(), {
      name: 'request_time_off',
      input: { shiftId: c.shifts.futurePublished.id },
    });
    expect(busy.output).toEqual({
      error: 'This shift already has a pending request',
    });
    await db.shiftRequest.deleteMany({
      where: {
        OR: [
          { shiftId: c.shifts.futurePublished.id },
          { targetShiftId: c.shifts.futurePublished.id },
        ],
      },
    });

    const mine = await turn(s, c.staff.id, atLoc1(), {
      name: 'request_time_off',
      input: { shiftId: c.shifts.futurePublished.id, reason: 'Dentist' },
    });
    const outcome = await s.actions.confirm(c.staff.id, mine.saved.action!.id);
    expect(outcome.action.status).toBe('succeeded');
    expect(
      await db.shiftRequest.count({
        where: {
          shiftId: c.shifts.futurePublished.id,
          type: 'time_off',
          status: 'pending',
        },
      }),
    ).toBe(1);
  });

  it('creates an organization from a conversation with no organization', async () => {
    const t = await turn(
      s,
      c.owner.id,
      {},
      {
        name: 'create_organization',
        input: {
          name: 'Lakeside Dental',
          type: 'Dental Practice',
          locationName: 'Downtown',
          address: '1 Main St',
          city: 'Austin',
          state: 'tx',
          zip: '78701',
        },
      },
    );
    expect(Object.keys(t.tools)).toEqual(['propose_change']);
    const outcome = await s.actions.confirm(c.owner.id, t.saved.action!.id);
    expect(outcome.action.status).toBe('succeeded');
    const org = await db.organization.findFirstOrThrow({
      where: { name: 'Lakeside Dental' },
    });
    expect(org.ownerId).toBe(c.owner.id);
    // The conversation keeps its scope.
    expect(
      (
        await db.aiConversation.findUniqueOrThrow({
          where: { id: t.conversation.id },
        })
      ).organizationId,
    ).toBeNull();
  });

  it('gives managers suggestions for their location and staff only their own', async () => {
    const kinds = (t: { suggestions: { key: string }[] }) =>
      t.suggestions.map((x) => x.key.split(':')[0]);
    const manager = await s.tips.tips(c.manager.id, atLoc1());
    expect(manager.guide?.kind).toBe('employee');
    expect(kinds(manager)).toEqual(
      expect.arrayContaining(['pending_requests', 'unpublished_drafts']),
    );
    const staff = await s.tips.tips(c.staff.id, atLoc1());
    expect(kinds(staff)).toContain('swaps_to_answer');
    for (const k of [
      'pending_requests',
      'unpublished_drafts',
      'open_shifts',
      'missing_hours',
    ]) {
      expect(kinds(staff)).not.toContain(k);
    }
    const owner = await s.tips.tips(c.owner.id, { orgId: c.org.id });
    expect(owner.guide?.kind).toBe('owner');
    expect(owner.guide?.steps.find((x) => x.key === 'publish')?.done).toBe(
      true,
    );
    // Elm St has no opening hours: the owner is told, the manager (not there) isn't.
    expect(kinds(owner)).toContain('missing_hours');
    expect(kinds(manager)).not.toContain('missing_hours');
    expect(owner.welcome).toBe(false);
    // Another organization's scope is refused like a chat.
    await expect(s.tips.tips(c.outsider.id, atLoc1())).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('welcomes a new person once, and shows their pending invitation', async () => {
    const newcomer = await db.user.create({
      data: {
        supabaseId: `sb-${c.tag}-new`,
        firstName: 'Nora',
        lastName: 'New',
        email: `nora-${c.tag}@example.com`,
        phoneNumber: '',
        emailVerified: true,
      },
    });
    const fresh = await s.tips.tips(newcomer.id, {});
    expect(fresh).toMatchObject({
      welcome: true,
      intent: null,
      invitations: [],
    });
    expect(fresh.guide?.kind).toBe('owner');
    expect(fresh.next?.key).toBe('create_organization');

    await db.memberRequest.create({
      data: {
        orgId: c.org.id,
        locationId: c.loc1.id,
        email: newcomer.email,
        invitedById: c.owner.id,
        role: 'staff',
        token: `tok-${c.tag}`,
        expiresAt: new Date(Date.now() + 86_400_000),
      },
    });
    await db.user.update({
      where: { id: newcomer.id },
      data: { niaOnboarding: 'join' },
    });
    const joining = await s.tips.tips(newcomer.id, {});
    expect(joining.welcome).toBe(false);
    expect(joining.guide?.kind).toBe('employee');
    expect(joining.invitations).toEqual([
      expect.objectContaining({
        token: `tok-${c.tag}`,
        organization: c.org.name,
        locations: ['Main St'],
      }),
    ]);
    expect(joining.suggestions[0].key).toMatch(/^invitation:/);

    // Someone else's address never sees it.
    const other = await s.tips.tips(c.outsider.id, {});
    expect(other.invitations).toEqual([]);

    await db.user.update({
      where: { id: newcomer.id },
      data: { niaOnboarding: 'explore' },
    });
    expect((await s.tips.tips(newcomer.id, {})).guide).toBeNull();
  });

  it('changes only the named days of the opening hours', async () => {
    await db.locationHours.deleteMany({ where: { locationId: c.loc1.id } });
    await db.locationHours.createMany({
      data: [0, 1, 2, 3, 4, 5].map((weekday) => ({
        locationId: c.loc1.id,
        weekday,
        startMinute: 540,
        endMinute: 1020,
      })),
    });
    const t = await turn(s, c.manager.id, atLoc1(), {
      name: 'set_location_hours',
      input: {
        close: ['Sat'],
        days: [{ day: 'Fri', start: '10:00', end: '14:00' }],
      },
    });
    expect(t.saved.action!.summary).not.toMatch(/Sat/);
    expect(t.saved.action!.summary).toMatch(/Fri 10:00 AM – 2:00 PM/);
    await s.actions.confirm(c.manager.id, t.saved.action!.id);
    const rows = await db.locationHours.findMany({
      where: { locationId: c.loc1.id },
      orderBy: { weekday: 'asc' },
    });
    expect(rows.map((r) => [r.weekday, r.startMinute, r.endMinute])).toEqual([
      [0, 540, 1020],
      [1, 540, 1020],
      [2, 540, 1020],
      [3, 540, 1020],
      [4, 600, 840],
    ]);

    // Closing a day and giving it hours at once is refused.
    const both = await turn(s, c.manager.id, atLoc1(), {
      name: 'set_location_hours',
      input: {
        close: ['Mon'],
        days: [{ day: 'Mon', start: '09:00', end: '10:00' }],
      },
    });
    expect(both.saved.action).toBeFalsy();
  });

  it('changes only the named days of your availability', async () => {
    await db.availabilityWindow.deleteMany({ where: { userId: c.staff.id } });
    await db.availabilityWindow.createMany({
      data: [0, 2].map((weekday) => ({
        userId: c.staff.id,
        weekday,
        startMinute: 480,
        endMinute: 960,
      })),
    });
    const t = await turn(s, c.staff.id, atLoc1(), {
      name: 'set_my_availability',
      input: {
        close: ['Wed'],
        days: [{ day: 'Sun', start: '08:00', end: '12:00' }],
      },
    });
    await s.actions.confirm(c.staff.id, t.saved.action!.id);
    const rows = await db.availabilityWindow.findMany({
      where: { userId: c.staff.id },
      orderBy: { weekday: 'asc' },
    });
    expect(rows.map((r) => [r.weekday, r.startMinute, r.endMinute])).toEqual([
      [0, 480, 960],
      [6, 480, 720],
    ]);
  });

  it('adds a range of days off, skipping ones already added', async () => {
    await db.unavailableDate.deleteMany({ where: { userId: c.staff.id } });
    await db.unavailableDate.create({
      data: { userId: c.staff.id, date: inDays(21) },
    });
    const t = await turn(s, c.staff.id, atLoc1(), {
      name: 'add_day_off',
      input: { date: inDays(20), to: inDays(23), note: 'Trip' },
    });
    expect(t.saved.action!.summary).toMatch(/Add 3 days.*\(1 already were\)/);
    const outcome = await s.actions.confirm(c.staff.id, t.saved.action!.id);
    expect(outcome.action.status).toBe('succeeded');
    const dates = await db.unavailableDate.findMany({
      where: { userId: c.staff.id },
      orderBy: { date: 'asc' },
    });
    expect(dates.map((d) => d.date)).toEqual(
      [20, 21, 22, 23].map((n) => inDays(n)),
    );

    const tooLong = await turn(s, c.staff.id, atLoc1(), {
      name: 'add_day_off',
      input: { date: inDays(40), to: inDays(80) },
    });
    expect(tooLong.saved.action).toBeFalsy();
  });

  it('creates a shift on each of several days with one confirmation', async () => {
    const days = [11, 12, 13].map((n) => inDays(n));
    const t = await turn(s, c.manager.id, atLoc1(), {
      name: 'create_shift',
      input: {
        dates: [...days, days[0]],
        start: '09:00',
        end: '17:00',
        person: c.staff.firstName,
      },
    });
    expect(t.saved.action!.summary).toMatch(
      /^Create 3 draft shifts, 9:00 AM – 5:00 PM on /,
    );
    const before = await shiftsAtLoc1();
    const outcome = await s.actions.confirm(c.manager.id, t.saved.action!.id);
    expect(outcome.action.status).toBe('succeeded');
    expect(outcome.message!.content).toMatch(
      /^Done: I created 3 draft shifts.* Want me to publish them now/,
    );
    expect(await shiftsAtLoc1()).toBe(before + 3);

    // Publishing is offered right away, as its own pending change on that message.
    expect(outcome.next).toMatchObject({ status: 'pending' });
    expect(outcome.next!.summary).toMatch(/^Publish 3 draft shifts from /);
    const published = await s.actions.confirm(c.manager.id, outcome.next!.id);
    expect(published.action.status).toBe('succeeded');
    const row = await db.aiAction.findUniqueOrThrow({
      where: { id: t.saved.action!.id },
    });
    const ids = (row.result as { shiftIds: string[] }).shiftIds;
    const statuses = await db.shift.findMany({
      where: { id: { in: ids } },
      select: { status: true },
    });
    expect(statuses.map((x) => x.status)).toEqual([
      'published',
      'published',
      'published',
    ]);
  });

  describe('organization-wide chats, a location by name', () => {
    const orgWide = () => ({ orgId: c.org.id });
    const call = runTool;

    it('lets the owner read a named location’s team', async () => {
      const { tools } = await turn(s, c.owner.id, orgWide(), null);
      const team = await call(tools, 'list_location_team', {
        location: 'main st',
      });
      expect(JSON.stringify(team)).toContain(c.manager.firstName);
      const missing = await call(tools, 'list_location_team', {
        location: 'Nowhere',
      });
      expect(missing.error).toMatch(/No location called "Nowhere"/);
    });

    it('keeps a manager to the locations they manage', async () => {
      const { tools } = await turn(s, c.manager.id, orgWide(), null);
      expect(
        await call(tools, 'list_location_team', { location: 'Main St' }),
      ).toHaveProperty('items');
      expect(
        await call(tools, 'list_location_team', { location: 'Elm St' }),
      ).toHaveProperty('error');
    });

    it('offers staff no location tools or changes', async () => {
      const { tools } = await turn(s, c.staff.id, orgWide(), null);
      expect(tools.list_location_team).toBeUndefined();
      expect(offeredChanges(tools)).not.toContain('set_location_hours');
    });

    it('proposes a change at the named location and runs it there on confirm', async () => {
      const conversation = await s.conversations.prepare(c.owner.id, {
        message: 'please',
        ...orgWide(),
      });
      const box = new ProposalBox();
      const tools = s.tools.forChat(
        {
          userId: c.owner.id,
          orgId: conversation.orgId,
          locationId: null,
          orgRole: conversation.access.orgRole,
          accessRole: conversation.access.accessRole,
          timezone: conversation.access.timezone,
        },
        box,
      );
      expect(offeredChanges(tools)).toContain('set_location_hours');
      // Without a location: the model is told to ask.
      const unnamed = await call(tools, 'propose_change', {
        change: 'set_location_hours',
        details: { close: ['Mon'] },
      });
      expect(unnamed.error).toMatch(/Which location/);
      const out = await call(tools, 'propose_change', {
        change: 'set_location_hours',
        location: 'Main St',
        details: { days: [{ day: 'Tue', start: '08:00', end: '12:00' }] },
      });
      expect(out).toMatchObject({ status: 'awaiting_confirmation' });
      const saved = await s.conversations.saveTurn(c.owner.id, conversation, {
        userMessage: 'please',
        assistantMessage: box.proposal!.summary,
        proposal: box.proposal,
      });
      const row = await db.aiAction.findUniqueOrThrow({
        where: { id: saved.action!.id },
      });
      expect(row.locationId).toBe(c.loc1.id);

      const outcome = await s.actions.confirm(c.owner.id, row.id);
      expect(outcome.action.status).toBe('succeeded');
      const hours = await db.locationHours.findMany({
        where: { locationId: c.loc1.id },
        orderBy: { weekday: 'asc' },
      });
      expect(hours.map((h) => [h.weekday, h.startMinute, h.endMinute])).toEqual(
        [
          [0, 480, 1020],
          [1, 480, 720],
        ],
      );
      expect(
        await db.locationHours.count({ where: { locationId: c.loc2.id } }),
      ).toBe(0);
    });
  });

  it('deletes proposed changes with the account', async () => {
    const t = await turn(s, c.staff.id, atLoc1(), {
      name: 'add_day_off',
      input: { date: inDays(20) },
    });
    expect(t.saved.action).toBeTruthy();
    await s.deletion.deleteAccount(
      c.staff,
      {
        id: c.staff.supabaseId,
        email: c.staff.email,
        app_metadata: { providers: ['email'] },
        user_metadata: {},
        identities: [],
      } as unknown as SupabaseUser,
      tokenSignedIn(30),
      'DELETE',
    );
    await settleNotifications(s.openedSpy);
    expect(await db.aiAction.count({ where: { userId: c.staff.id } })).toBe(0);
  });
});
