import {
  BadRequestException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import type { User } from '@prisma/client';
import type { User as SupabaseUser } from '@supabase/supabase-js';
import { AiConversationService } from '../../src/ai/ai-conversation.service';
import { OrgAccessService } from '../../src/organizations/org-access.service';
import { tokenSignedIn } from '../../src/test-utils/tokens';
import { seedClinic, type Clinic } from './fixtures';
import {
  captureLogs,
  closePrisma,
  makeServices,
  settleNotifications,
  testPrisma,
} from './harness';

const supabaseUserFor = (u: User) =>
  ({
    id: u.supabaseId,
    email: u.email,
    app_metadata: { providers: ['email'] },
    user_metadata: {},
    identities: [],
  }) as unknown as SupabaseUser;

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('AI conversations on real Postgres', () => {
  const db = testPrisma();
  const conversations = new AiConversationService(db, new OrgAccessService(db));
  let c: Clinic;

  beforeEach(async () => {
    captureLogs();
    c = await seedClinic(db);
  });
  afterEach(() => jest.restoreAllMocks());
  afterAll(async () => closePrisma());

  const atLoc1 = () => ({ orgId: c.org.id, locationId: c.loc1.id });

  async function exchange(user: User, dto: object, q: string, a: string) {
    const conv = await conversations.prepare(user.id, { message: q, ...dto });
    await conversations.saveTurn(user.id, conv, {
      userMessage: q,
      assistantMessage: a,
    });
    return conv;
  }

  it('saves nothing until an answer is saved', async () => {
    const conv = await conversations.prepare(c.staff.id, {
      message: 'hi',
      ...atLoc1(),
    });
    expect(conv.isNew).toBe(true);
    // The answer failed: saveExchange never ran.
    expect(
      await db.aiConversation.count({ where: { userId: c.staff.id } }),
    ).toBe(0);
  });

  it('titles a new conversation from its first question', async () => {
    const conv = await exchange(
      c.staff,
      atLoc1(),
      `  When   do I work ${'x'.repeat(120)}`,
      'a',
    );
    const row = await db.aiConversation.findUniqueOrThrow({
      where: { id: conv.id },
    });
    expect(row.title).toMatch(/^When do I work x+…$/);
    expect(row.title!.length).toBe(80);
  });

  it('keeps history in order, with the access it was written under', async () => {
    const first = await exchange(c.staff, atLoc1(), 'q1', 'a1');
    await exchange(c.staff, { conversationId: first.id }, 'q2', 'a2');

    const next = await conversations.prepare(c.staff.id, {
      message: 'q3',
      conversationId: first.id,
    });
    expect(next.history.map((m) => m.content)).toEqual([
      'q1',
      'a1',
      'q2',
      'a2',
    ]);
    const rows = await db.aiMessage.findMany({
      where: { conversationId: first.id },
      orderBy: { seq: 'asc' },
    });
    expect(rows.map((r) => [r.role, r.accessRole])).toEqual([
      ['user', 'staff'],
      ['assistant', 'staff'],
      ['user', 'staff'],
      ['assistant', 'staff'],
    ]);
    expect(next.access).toMatchObject({
      accessRole: 'staff',
      location: { name: 'Main St', timezone: 'America/New_York' },
    });
  });

  it("refuses someone else's conversation and a change of scope", async () => {
    const conv = await exchange(c.staff, atLoc1(), 'q', 'a');
    await expect(
      conversations.prepare(c.coworker.id, {
        message: 'q',
        conversationId: conv.id,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      conversations.prepare(c.staff.id, {
        message: 'q',
        conversationId: conv.id,
        locationId: c.loc2.id,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('refuses a location the person no longer works at', async () => {
    const conv = await exchange(c.staff, atLoc1(), 'q', 'a');
    await db.locationMember.deleteMany({
      where: { userId: c.staff.id, locationId: c.loc1.id },
    });
    await expect(
      conversations.prepare(c.staff.id, {
        message: 'q',
        conversationId: conv.id,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('stops replaying manager history after a demotion to staff', async () => {
    const conv = await exchange(
      c.manager,
      atLoc1(),
      'who is off Friday?',
      'Cara and Sam are off Friday.',
    );
    await db.locationMember.updateMany({
      where: { userId: c.manager.id, locationId: c.loc1.id },
      data: { role: 'staff' },
    });

    const after = await conversations.prepare(c.manager.id, {
      message: 'and Saturday?',
      conversationId: conv.id,
    });
    expect(after.access.accessRole).toBe('staff');
    expect(after.history).toEqual([]);
    // Still stored in full.
    expect(
      await db.aiMessage.count({ where: { conversationId: conv.id } }),
    ).toBe(2);
  });

  it('stops replaying org-wide history after losing one of several managed locations', async () => {
    await db.locationMember.create({
      data: { locationId: c.loc2.id, userId: c.manager.id, role: 'manager' },
    });
    const orgWide = { orgId: c.org.id };
    const conv = await exchange(
      c.manager,
      orgWide,
      'who is off at Elm St?',
      'Sam is off.',
    );
    const before = await conversations.prepare(c.manager.id, {
      message: 'q',
      conversationId: conv.id,
    });
    expect(before.access).toMatchObject({ accessRole: 'manager' });
    expect(before.history).toHaveLength(2);

    // Still a manager (of Main St), so the rank alone wouldn't hide it.
    await db.locationMember.deleteMany({
      where: { userId: c.manager.id, locationId: c.loc2.id },
    });
    const after = await conversations.prepare(c.manager.id, {
      message: 'q',
      conversationId: conv.id,
    });
    expect(after.access.accessRole).toBe('manager');
    expect(after.history).toEqual([]);

    // The apps get the same rule: the old messages come back hidden.
    const page = await conversations.messages(c.manager.id, conv.id, {});
    expect(page.messages).toEqual([
      expect.objectContaining({
        role: 'assistant',
        hidden: true,
        content: null,
      }),
      expect.objectContaining({ role: 'user', hidden: true, content: null }),
    ]);

    // New messages under the new access are visible again.
    await exchange(
      c.manager,
      { conversationId: conv.id },
      'and Main St?',
      'Nobody.',
    );
    const later = await conversations.prepare(c.manager.id, {
      message: 'q',
      conversationId: conv.id,
    });
    expect(later.history.map((m) => m.content)).toEqual([
      'and Main St?',
      'Nobody.',
    ]);
  });

  it('keeps org-wide history when a location is added', async () => {
    const conv = await exchange(c.manager, { orgId: c.org.id }, 'q', 'a');
    await db.locationMember.create({
      data: { locationId: c.loc2.id, userId: c.manager.id, role: 'manager' },
    });
    const after = await conversations.prepare(c.manager.id, {
      message: 'q',
      conversationId: conv.id,
    });
    expect(after.history).toHaveLength(2);
  });

  it('lists conversations of exactly one scope, newest first, and deletes them', async () => {
    const a = await exchange(c.staff, atLoc1(), 'first', 'a');
    await exchange(c.staff, { orgId: c.org.id }, 'org-wide', 'a');
    const b = await exchange(c.staff, atLoc1(), 'second', 'a');
    const page = await conversations.list(c.staff.id, atLoc1(), { limit: 1 });
    expect(page.conversations.map((x) => x.id)).toEqual([b.id]);
    const next = await conversations.list(c.staff.id, atLoc1(), {
      limit: 1,
      cursor: page.nextCursor!,
    });
    expect(next.conversations.map((x) => x.id)).toEqual([a.id]);
    expect(next.nextCursor).toBeNull();
    // Someone else's location: refused like the chat itself.
    await expect(
      conversations.list(
        c.coworker.id,
        { orgId: c.org.id, locationId: c.loc2.id },
        {},
      ),
    ).rejects.toBeInstanceOf(NotFoundException);

    await expect(
      conversations.remove(c.coworker.id, a.id),
    ).rejects.toBeInstanceOf(NotFoundException);
    await conversations.remove(c.staff.id, a.id);
    expect(await db.aiMessage.count({ where: { conversationId: a.id } })).toBe(
      0,
    );
  });

  it('is deleted with the account', async () => {
    const s = makeServices();
    await exchange(c.staff, atLoc1(), 'q', 'a');
    await exchange(c.staff, {}, 'general', 'answer');
    const other = await exchange(c.coworker, atLoc1(), 'q', 'a');

    await s.deletion.deleteAccount(
      c.staff,
      supabaseUserFor(c.staff),
      tokenSignedIn(30),
      'DELETE',
    );
    await settleNotifications(s.openedSpy);

    expect(
      await db.aiConversation.count({ where: { userId: c.staff.id } }),
    ).toBe(0);
    expect(
      await db.aiMessage.count({
        where: { conversation: { userId: c.staff.id } },
      }),
    ).toBe(0);
    expect(
      await db.aiMessage.count({ where: { conversationId: other.id } }),
    ).toBe(2);
  });

  it('saves nothing for an answer that finishes while the account is deleted', async () => {
    const conv = await conversations.prepare(c.staff.id, {
      message: 'q',
      ...atLoc1(),
    });

    // Stand in for the deletion's transaction: lock the row, mark it deleted, hold.
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    const deletion = db.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT 1 FROM users WHERE id = ${c.staff.id} FOR UPDATE`;
        await tx.user.update({
          where: { id: c.staff.id },
          data: { deletedAt: new Date() },
        });
        await held;
      },
      { timeout: 10_000 },
    );
    await pause(100);

    const save = conversations.saveTurn(c.staff.id, conv, {
      userMessage: 'q',
      assistantMessage: 'a',
    });
    const outcome = save.then(
      () => 'saved',
      (e: unknown) => e,
    );
    await pause(200);
    // Still waiting on the lock.
    expect(
      await db.aiConversation.count({ where: { userId: c.staff.id } }),
    ).toBe(0);
    release();
    await deletion;

    expect(await outcome).toBeInstanceOf(UnauthorizedException);
    expect(
      await db.aiConversation.count({ where: { userId: c.staff.id } }),
    ).toBe(0);
  });
});
