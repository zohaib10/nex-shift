import { randomUUID } from 'crypto';
import type { User as SupabaseUser } from '@supabase/supabase-js';
import type { KafkaService } from '../../src/kafka/kafka.service';
import { AvailabilityService } from '../../src/availability/availability.service';
import { OrgAccessService } from '../../src/organizations/org-access.service';
import { InvitesService } from '../../src/invites/invites.service';
import type { EmailService } from '../../src/email/email.service';
import { ShiftRequestsService } from '../../src/shifts/shift-requests.service';
import { ShiftsService } from '../../src/shifts/shifts.service';
import { ActivityService } from '../../src/transactions/activity.service';
import { OutboxPublisher } from '../../src/transactions/outbox-publisher.service';
import type { TransactionEvent } from '../../src/transactions/transaction-event';
import { TransactionsConsumer } from '../../src/transactions/transactions-consumer.service';
import { TransactionsService } from '../../src/transactions/transactions.service';
import { seedClinic, type Clinic } from './fixtures';
import {
  captureLogs,
  closePrisma,
  makeServices,
  settleNotifications,
  testPrisma,
} from './harness';
import { tokenSignedIn } from '../../src/test-utils/tokens';
import type { User } from '@prisma/client';

const HOUR = 3_600_000;

/** A Kafka stand-in that's on, recording what was published. */
function kafkaOn(publish: (n: number) => boolean = () => true) {
  const sent: TransactionEvent[] = [];
  const kafka = {
    topic: 'nexshift.events',
    isEnabled: () => true,
    publishBatch: jest.fn((_topic: string, messages: { value: string }[]) => {
      const ok = publish(messages.length);
      if (ok)
        sent.push(
          ...messages.map((m) => JSON.parse(m.value) as TransactionEvent),
        );
      return Promise.resolve(ok);
    }),
  };
  return {
    kafka: kafka as unknown as KafkaService,
    sent,
    publishBatch: kafka.publishBatch,
  };
}

/** A token like Supabase's: only the payload matters here (AuthGuard verified it). */
const fakeToken = (payload: object) =>
  `x.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.y`;

/** Transaction tracking on real Postgres: outbox writes, publishing, consuming, ingestion. Kafka itself is stubbed. */
describe('Transaction events on real Postgres', () => {
  const db = testPrisma();
  let s: ReturnType<typeof makeServices>;
  let c: Clinic;
  let shifts: ShiftsService;

  beforeEach(async () => {
    captureLogs();
    s = makeServices();
    c = await seedClinic(db);
    const access = new OrgAccessService(db);
    const availability = new AvailabilityService(db, s.events);
    const requests = new ShiftRequestsService(
      db,
      access,
      availability,
      s.notifications,
      s.events,
    );
    shifts = new ShiftsService(
      db,
      access,
      availability,
      s.notifications,
      requests,
      s.events,
    );
  });
  afterEach(() => jest.restoreAllMocks());
  afterAll(async () => closePrisma());

  const outboxFor = (entityId: string) =>
    db.outboxEvent.findMany({
      where: { payload: { path: ['entityId'], equals: entityId } },
    });

  describe('business events go through the outbox with the change', () => {
    it('creating a shift writes the shift and SHIFT_CREATED together, without the notes', async () => {
      const start = Date.now() + 5 * 24 * HOUR;
      const shift = await shifts.create(c.org.id, c.manager.id, {
        locationId: c.loc1.id,
        userId: c.staff.id,
        startsAt: new Date(start).toISOString(),
        endsAt: new Date(start + 8 * HOUR).toISOString(),
        notes: 'Covering for Dr. Patel, patient in room 4',
      });
      const [row] = await outboxFor(shift.id);
      expect(row.status).toBe('pending'); // Kafka is off: it waits
      const e = row.payload as unknown as TransactionEvent;
      expect(e).toMatchObject({
        action: 'SHIFT_CREATED',
        category: 'BUSINESS',
        status: 'SUCCESS',
        schemaVersion: 1,
        userId: c.manager.id,
        targetUserId: c.staff.id,
        organizationId: c.org.id,
        locationId: c.loc1.id,
        entityType: 'SHIFT',
        entityId: shift.id,
        source: 'SYSTEM', // no request in a test
      });
      expect(JSON.stringify(e)).not.toContain('Patel');
    });

    it('updating a shift records what changed, before and after', async () => {
      const shift = c.shifts.futurePublished;
      const later = new Date(shift.startsAt.getTime() + HOUR);
      await shifts.update(c.org.id, c.manager.id, shift.id, {
        startsAt: later.toISOString(),
        endsAt: new Date(shift.endsAt.getTime() + HOUR).toISOString(),
      });
      const rows = await outboxFor(shift.id);
      const e = rows
        .map((r) => r.payload as unknown as TransactionEvent)
        .find((x) => x.action === 'SHIFT_UPDATED')!;
      expect(e.previousState).toMatchObject({
        startsAt: shift.startsAt.toISOString(),
      });
      expect(e.newState).toMatchObject({ startsAt: later.toISOString() });
      expect(e.metadata).toMatchObject({
        changedFields: ['startsAt', 'endsAt'],
        retimed: true,
      });
    });

    it('if the event cannot be written, the change is rolled back too', async () => {
      // An outbox row the database refuses (not a UUID), in place of the real one.
      jest.spyOn(s.events, 'outbox').mockReturnValueOnce(
        db.outboxEvent.createMany({
          data: [{ id: 'not-a-uuid', payload: {} }],
        }),
      );
      const before = await db.shift.count({ where: { locationId: c.loc1.id } });
      const start = Date.now() + 6 * 24 * HOUR;
      await expect(
        shifts.create(c.org.id, c.manager.id, {
          locationId: c.loc1.id,
          startsAt: new Date(start).toISOString(),
          endsAt: new Date(start + 4 * HOUR).toISOString(),
        }),
      ).rejects.toThrow();
      expect(await db.shift.count({ where: { locationId: c.loc1.id } })).toBe(
        before,
      );
    });

    it('an invite is recorded by id: never the email or the token', async () => {
      const invites = new InvitesService(
        db,
        s.email as unknown as EmailService,
        new OrgAccessService(db),
        s.events,
      );
      const email = `new.${randomUUID().slice(0, 6)}@example.test`;
      const { requests } = await invites.inviteMember(c.org.id, c.admin.id, {
        email,
        locationIds: [c.loc1.id],
        role: 'staff',
      });
      const [row] = await outboxFor(requests[0].id);
      const text = JSON.stringify(row.payload);
      expect(text).toContain('MEMBER_INVITED');
      expect(text).not.toContain(email);
      expect(text).not.toContain(requests[0].token);
    });
  });

  describe('sign-in', () => {
    it('is recorded once per real sign-in, however often the app syncs', async () => {
      const sessionId = randomUUID();
      const at = Math.floor(Date.now() / 1000) - 60;
      const token = fakeToken({
        session_id: sessionId,
        amr: [{ method: 'oauth', timestamp: at }],
      });
      const supabaseUser = {
        id: c.staff.supabaseId,
        app_metadata: { provider: 'google' },
        identities: [
          {
            provider: 'google',
            last_sign_in_at: new Date(at * 1000).toISOString(),
          },
        ],
      } as unknown as SupabaseUser;

      await s.auth.sync(supabaseUser, token);
      await s.auth.sync(supabaseUser, token);
      await s.auth.sync(supabaseUser, token);

      const rows = await db.outboxEvent.findMany({
        where: { payload: { path: ['sessionId'], equals: sessionId } },
      });
      expect(rows).toHaveLength(1);
      expect(rows[0].payload).toMatchObject({
        action: 'USER_LOGGED_IN',
        category: 'AUTH',
        userId: c.staff.id,
        timestamp: new Date(at * 1000).toISOString(),
        metadata: {
          authProvider: 'GOOGLE',
          authMethod: 'oauth',
          reportedBy: 'SERVER',
        },
      });
      expect(JSON.stringify(rows[0].payload)).not.toContain(token);
    });
  });

  describe('publishing and consuming', () => {
    it('publishes pending events, retries after a failure with a delay, and never drops them', async () => {
      const shift = await shifts.create(c.org.id, c.manager.id, {
        locationId: c.loc1.id,
        startsAt: new Date(Date.now() + 7 * 24 * HOUR).toISOString(),
        endsAt: new Date(Date.now() + 7 * 24 * HOUR + 4 * HOUR).toISOString(),
      });
      const [{ id }] = await outboxFor(shift.id);

      let up = false;
      const { kafka, sent } = kafkaOn(() => up);
      const publisher = new OutboxPublisher(db, kafka);

      await publisher.tick(); // Kafka down
      let row = await db.outboxEvent.findUniqueOrThrow({ where: { id } });
      expect(row).toMatchObject({
        status: 'pending',
        attempts: 1,
        claimedAt: null,
      });
      expect(row.nextAttemptAt.getTime()).toBeGreaterThan(Date.now() - 1000);

      up = true; // Kafka back; make it due now
      await db.outboxEvent.update({
        where: { id },
        data: { nextAttemptAt: new Date(Date.now() - 1000) },
      });
      await publisher.tick();
      row = await db.outboxEvent.findUniqueOrThrow({ where: { id } });
      expect(row.status).toBe('published');
      expect(row.publishedAt).toBeInstanceOf(Date);
      expect(sent.find((e) => e.eventId === id)).toMatchObject({
        action: 'SHIFT_CREATED',
      });
    });

    it('takes over a claim an instance abandoned', async () => {
      const id = randomUUID();
      const event = s.events.build({
        eventId: id,
        action: 'POSITION_DELETED',
        organizationId: c.org.id,
      });
      await db.outboxEvent.create({
        data: {
          id,
          payload: event as never,
          status: 'processing',
          claimedAt: new Date(Date.now() - 10 * 60_000),
        },
      });
      const { kafka } = kafkaOn();
      await new OutboxPublisher(db, kafka).tick();
      expect(
        (await db.outboxEvent.findUniqueOrThrow({ where: { id } })).status,
      ).toBe('published');
    });

    it('the consumer stores each event once and skips messages that are not events', async () => {
      const consumer = new TransactionsConsumer(db, kafkaOn().kafka);
      const event = s.events.build({
        action: 'SHIFT_DELETED',
        organizationId: c.org.id,
        entityType: 'SHIFT',
        entityId: randomUUID(),
      });
      const msg = (v: string) =>
        ({ value: Buffer.from(v), offset: '0' }) as never;
      await consumer.save([
        msg(JSON.stringify(event)),
        msg(JSON.stringify(event)), // delivered twice
        msg('hello kafka'), // plain text
        msg(JSON.stringify({ event: 'login', userId: 'u1' })), // JSON, but not our event
      ]);
      await consumer.save([msg(JSON.stringify(event))]); // redelivered later
      const rows = await db.transactionEvent.findMany({
        where: { eventId: event.eventId },
      });
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        action: 'SHIFT_DELETED',
        category: 'BUSINESS',
        organizationId: c.org.id,
      });
    });
  });

  describe('activity of deleted accounts', () => {
    const msg = (e: TransactionEvent) =>
      ({ value: Buffer.from(JSON.stringify(e)), offset: '0' }) as never;
    const deleteAccount = async (u: User) => {
      await s.deletion.deleteAccount(
        u,
        {
          id: u.supabaseId,
          app_metadata: { providers: ['email'] },
          identities: [],
        } as unknown as SupabaseUser,
        tokenSignedIn(30),
        'DELETE',
      );
      await settleNotifications(s.openedSpy);
    };
    const activityOf = (userId: string) =>
      db.transactionEvent.count({ where: { userId, category: 'ACTIVITY' } });
    /** Whether `p` settles within `ms` (false = still blocked). */
    const settlesWithin = (p: Promise<unknown>, ms: number) =>
      Promise.race([
        p.then(() => true),
        new Promise<boolean>((r) => setTimeout(() => r(false), ms)),
      ]);
    /** A gate a test opens later, and a signal that code reached it. */
    const gate = () => {
      let open!: () => void;
      let arrived!: () => void;
      return {
        opened: new Promise<void>((r) => (open = r)),
        reached: new Promise<void>((r) => (arrived = r)),
        open: () => open(),
        arrive: () => arrived(),
      };
    };

    it("drops a deleted or unknown user's delayed activity, and keeps their business events", async () => {
      const consumer = new TransactionsConsumer(db, kafkaOn().kafka);
      await deleteAccount(c.staff);
      const late = s.events.build({
        action: 'SCREEN_VIEWED',
        userId: c.staff.id,
        organizationId: c.org.id,
      });
      const unknown = s.events.build({
        action: 'APP_OPENED',
        userId: randomUUID(),
      });
      const business = s.events.build({
        action: 'SHIFT_DECLINED',
        userId: c.staff.id,
        organizationId: c.org.id,
      });
      const live = s.events.build({
        action: 'SCREEN_VIEWED',
        userId: c.coworker.id,
        organizationId: c.org.id,
      });

      await consumer.save([msg(late), msg(unknown), msg(business), msg(live)]);

      const stored = (
        await db.transactionEvent.findMany({
          where: {
            eventId: {
              in: [late, unknown, business, live].map((e) => e.eventId),
            },
          },
          select: { eventId: true },
        })
      ).map((r) => r.eventId);
      expect(stored.sort()).toEqual([business.eventId, live.eventId].sort());
    });

    it('a deletion already running: the consumer waits for it, then drops the activity', async () => {
      const consumer = new TransactionsConsumer(db, kafkaOn().kafka);
      // Pause the deletion inside its transaction, after it has locked the
      // user and deleted their activity, before it commits.
      const g = gate();
      const record = s.events.recordWithinTransaction.bind(s.events);
      jest
        .spyOn(s.events, 'recordWithinTransaction')
        .mockImplementation(async (tx, e) => {
          if (e.action === 'ACCOUNT_DELETED') {
            g.arrive();
            await g.opened;
          }
          return record(tx, e);
        });
      const deletion = deleteAccount(c.staff);
      await g.reached;

      const late = s.events.build({
        action: 'SCHEDULE_VIEWED',
        userId: c.staff.id,
        organizationId: c.org.id,
      });
      const saving = consumer.save([msg(late)]);
      expect(await settlesWithin(saving, 300)).toBe(false); // blocked on the user's row

      g.open();
      await deletion;
      await expect(saving).resolves.toBe(0);
      expect(await activityOf(c.staff.id)).toBe(0);
    });

    it('a batch already inserting: the deletion waits for it, then deletes what it inserted', async () => {
      const consumer = new TransactionsConsumer(db, kafkaOn().kafka);
      // Pause the consumer inside its transaction, after it has locked the
      // user and before it inserts.
      const g = gate();
      type WithInsert = { insert: (...args: unknown[]) => Promise<number> };
      const proto = TransactionsConsumer.prototype as unknown as WithInsert;
      const insert = proto.insert;
      jest.spyOn(proto, 'insert').mockImplementation(async function (
        this: unknown,
        ...args
      ) {
        g.arrive();
        await g.opened;
        return insert.apply(this, args);
      });
      const late = s.events.build({
        action: 'REQUESTS_VIEWED',
        userId: c.staff.id,
        organizationId: c.org.id,
      });
      const saving = consumer.save([msg(late)]);
      await g.reached;

      const deletion = deleteAccount(c.staff);
      expect(await settlesWithin(deletion, 300)).toBe(false); // waits for the batch

      g.open();
      await expect(saving).resolves.toBe(1);
      await deletion;
      expect(await activityOf(c.staff.id)).toBe(0);
      expect(
        await db.outboxEvent.count({
          where: {
            payload: { path: ['action'], equals: 'ACCOUNT_DELETED' },
            AND: { payload: { path: ['userId'], equals: c.staff.id } },
          },
        }),
      ).toBe(1);
    });
  });

  describe('activity from the apps', () => {
    it('keeps events in the person’s own organization and locations, drops the rest, and allowlists metadata', async () => {
      const { kafka, publishBatch } = kafkaOn();
      const events = new TransactionsService(db, kafka);
      const enqueue = jest.spyOn(events, 'enqueue');
      const activity = new ActivityService(db, events);
      const now = new Date().toISOString();
      const ev = (over: object) => ({
        eventId: randomUUID(),
        action: 'SCREEN_VIEWED',
        timestamp: now,
        ...over,
      });

      const result = await activity.ingest(c.staff, {
        events: [
          ev({
            organizationId: c.org.id,
            metadata: {
              screen: '/schedule',
              email: 'x@y.z',
              note: 'free text',
            },
          }),
          ev({ organizationId: c.otherOrg.id }), // not theirs
          ev({ organizationId: c.org.id, locationId: c.otherLoc.id }), // another org's location
          ev({
            timestamp: new Date(Date.now() - 30 * 24 * HOUR).toISOString(),
          }), // too old
        ],
      });
      expect(result).toEqual({ accepted: 1, rejected: 3, collected: true });
      const [built] = enqueue.mock.calls[0][0];
      expect(built).toMatchObject({
        action: 'SCREEN_VIEWED',
        category: 'ACTIVITY',
        userId: c.staff.id,
        organizationId: c.org.id,
        metadata: { screen: '/schedule', reportedBy: 'CLIENT' },
      });
      expect(built.metadata).not.toHaveProperty('email');
      expect(built.metadata).not.toHaveProperty('note');
      await events.flush();
      expect(publishBatch).toHaveBeenCalledTimes(1);
    });

    it('collects nothing while Kafka is off', async () => {
      const activity = new ActivityService(db, s.events); // the harness's Kafka is off
      const result = await activity.ingest(c.staff, {
        events: [
          {
            eventId: randomUUID(),
            action: 'APP_OPENED',
            timestamp: new Date().toISOString(),
          },
        ],
      });
      expect(result).toEqual({ accepted: 0, rejected: 0, collected: false });
      expect(s.events.enqueue([s.events.build({ action: 'APP_OPENED' })])).toBe(
        0,
      );
    });
  });
});
