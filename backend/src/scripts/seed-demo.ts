/**
 * Local testing only: fills an organization with a realistic team and
 * about six months of scheduling, so every screen (and the Analytics page)
 * has something to show.
 *
 *   npm run seed:demo -- --org <orgId> --dry-run   # show what it would add
 *   npm run seed:demo -- --org <orgId>             # (re)seed: removes the last seed first
 *   npm run seed:demo -- --org <orgId> --remove    # remove the seed only
 *
 * What it adds (all marked so it can be removed again):
 * - 30 people named after footballers, emails zohaib.m.ahmad+<handle>@gmail.com,
 *   `supabaseId` "seed-demo-<handle>". They have no Supabase login, so nobody
 *   can sign in as them; they exist to be scheduled, managed and counted.
 *   Three are location managers and create every seeded shift.
 * - Two more locations beside the existing one: an urgent care open 7 AM–11 PM
 *   every day and a 24/7 emergency department (overnight shifts).
 * - Shifts from 180 days ago to 3 weeks ahead: published in the past and next
 *   week, mostly drafts after; some open, cancelled and no-shows; thinner
 *   Friday afternoons at the clinic, thin weekend nights at the ED; a few
 *   people over 40 hours a week.
 * - Weekly availability and upcoming days off (a few shifts land on them, so
 *   availability conflicts show), and time off / time change / swap requests
 *   in every state, decided by the managers.
 *
 * Written straight to the database (no emails, pushes or events). Refuses
 * any database that isn't on localhost. Deterministic: the same run gives
 * the same data.
 */
import { randomUUID } from 'node:crypto';
import { Prisma, PrismaClient } from '@prisma/client';
import { resolveTimezone } from '../locations/timezones';
import {
  addDays,
  dateKeyIn,
  startOfWeek,
  weekdayOf,
  zonedToUtc,
} from '../common/zoned-time';

const SEED_PREFIX = 'seed-demo-';
const DAYS_BACK = 180;
const DAYS_AHEAD = 21;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

type Pos =
  | 'Physician'
  | 'Nurse Practitioner'
  | 'RN'
  | 'Medical Assistant'
  | 'Front Desk'
  | 'Pharmacist';
type Site = 'main' | 'urgent' | 'ed';

interface Player {
  handle: string;
  first: string;
  last: string;
  positions: Pos[];
  sites: Site[];
  manages?: Site;
  /** Takes extra shifts: some weeks go over 40 h. */
  workhorse?: boolean;
}

const PLAYERS: Player[] = [
  {
    handle: 'modric',
    first: 'Luka',
    last: 'Modrić',
    positions: ['Physician'],
    sites: ['main'],
    manages: 'main',
  },
  {
    handle: 'kroos',
    first: 'Toni',
    last: 'Kroos',
    positions: ['Nurse Practitioner'],
    sites: ['urgent'],
    manages: 'urgent',
  },
  {
    handle: 'vandijk',
    first: 'Virgil',
    last: 'van Dijk',
    positions: ['RN'],
    sites: ['ed'],
    manages: 'ed',
  },
  {
    handle: 'messi',
    first: 'Lionel',
    last: 'Messi',
    positions: ['Physician'],
    sites: ['main', 'urgent'],
  },
  {
    handle: 'ronaldo',
    first: 'Cristiano',
    last: 'Ronaldo',
    positions: ['Physician'],
    sites: ['ed'],
    workhorse: true,
  },
  {
    handle: 'lewandowski',
    first: 'Robert',
    last: 'Lewandowski',
    positions: ['Physician'],
    sites: ['ed', 'urgent'],
  },
  {
    handle: 'dias',
    first: 'Rúben',
    last: 'Dias',
    positions: ['Physician'],
    sites: ['ed'],
  },
  {
    handle: 'saliba',
    first: 'William',
    last: 'Saliba',
    positions: ['Physician'],
    sites: ['ed'],
    workhorse: true,
  },
  {
    handle: 'hakimi',
    first: 'Achraf',
    last: 'Hakimi',
    positions: ['RN'],
    sites: ['ed'],
  },
  {
    handle: 'trent',
    first: 'Trent',
    last: 'Alexander-Arnold',
    positions: ['RN'],
    sites: ['ed'],
  },
  {
    handle: 'rodri',
    first: 'Rodrigo',
    last: 'Hernández',
    positions: ['Physician'],
    sites: ['main', 'ed'],
  },
  {
    handle: 'kane',
    first: 'Harry',
    last: 'Kane',
    positions: ['Nurse Practitioner'],
    sites: ['main', 'urgent'],
  },
  {
    handle: 'debruyne',
    first: 'Kevin',
    last: 'De Bruyne',
    positions: ['Nurse Practitioner', 'RN'],
    sites: ['urgent'],
  },
  {
    handle: 'mbappe',
    first: 'Kylian',
    last: 'Mbappé',
    positions: ['RN'],
    sites: ['main', 'urgent'],
  },
  {
    handle: 'haaland',
    first: 'Erling',
    last: 'Haaland',
    positions: ['RN'],
    sites: ['ed'],
    workhorse: true,
  },
  {
    handle: 'salah',
    first: 'Mohamed',
    last: 'Salah',
    positions: ['RN'],
    sites: ['urgent'],
  },
  {
    handle: 'benzema',
    first: 'Karim',
    last: 'Benzema',
    positions: ['RN'],
    sites: ['ed'],
  },
  {
    handle: 'kimmich',
    first: 'Joshua',
    last: 'Kimmich',
    positions: ['RN'],
    sites: ['main'],
  },
  {
    handle: 'son',
    first: 'Heung-min',
    last: 'Son',
    positions: ['RN'],
    sites: ['ed', 'urgent'],
  },
  {
    handle: 'osimhen',
    first: 'Victor',
    last: 'Osimhen',
    positions: ['RN'],
    sites: ['ed'],
    workhorse: true,
  },
  {
    handle: 'palmer',
    first: 'Cole',
    last: 'Palmer',
    positions: ['RN'],
    sites: ['urgent'],
  },
  {
    handle: 'neymar',
    first: 'Neymar',
    last: 'Júnior',
    positions: ['Medical Assistant'],
    sites: ['main'],
  },
  {
    handle: 'pedri',
    first: 'Pedri',
    last: 'González',
    positions: ['Medical Assistant'],
    sites: ['main', 'urgent'],
  },
  {
    handle: 'musiala',
    first: 'Jamal',
    last: 'Musiala',
    positions: ['Medical Assistant'],
    sites: ['urgent'],
  },
  {
    handle: 'valverde',
    first: 'Federico',
    last: 'Valverde',
    positions: ['Medical Assistant'],
    sites: ['ed'],
  },
  {
    handle: 'foden',
    first: 'Phil',
    last: 'Foden',
    positions: ['Medical Assistant', 'Front Desk'],
    sites: ['main'],
  },
  {
    handle: 'gavi',
    first: 'Pablo',
    last: 'Gavi',
    positions: ['Front Desk'],
    sites: ['main'],
  },
  {
    handle: 'griezmann',
    first: 'Antoine',
    last: 'Griezmann',
    positions: ['Front Desk'],
    sites: ['urgent'],
  },
  {
    handle: 'lautaro',
    first: 'Lautaro',
    last: 'Martínez',
    positions: ['Front Desk', 'Medical Assistant'],
    sites: ['urgent', 'main'],
  },
  {
    handle: 'alisson',
    first: 'Alisson',
    last: 'Becker',
    positions: ['Pharmacist'],
    sites: ['main'],
  },
];

const NEW_LOCATIONS: {
  site: Site;
  name: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  hours: [number, number][];
}[] = [
  {
    site: 'urgent',
    name: 'Pasadena Urgent Care',
    address: '100 E Colorado Blvd',
    city: 'Pasadena',
    state: 'CA',
    zip: '91101',
    hours: Array.from({ length: 7 }, () => [420, 1380] as [number, number]),
  },
  {
    site: 'ed',
    name: 'San Diego Emergency',
    address: '200 Harbor Dr',
    city: 'San Diego',
    state: 'CA',
    zip: '92101',
    hours: Array.from({ length: 7 }, () => [0, 1440] as [number, number]),
  },
];

/** A slot to fill each day: position, local start and end minute (end ≤ start = next day), weekdays (0 = Mon). */
interface Slot {
  pos: Pos;
  start: number;
  end: number;
  days?: number[];
  /** Chance it isn't scheduled at all (a coverage gap). */
  skip?: number;
}
const WEEKDAYS = [0, 1, 2, 3, 4];
const SLOTS: Record<Site, Slot[]> = {
  // Open Mon–Fri 9–5 (its existing hours). Friday afternoons run thin.
  main: [
    { pos: 'Physician', start: 540, end: 1020, days: [0, 1, 2, 3] },
    { pos: 'Physician', start: 540, end: 780, days: [4] },
    { pos: 'RN', start: 540, end: 1020, days: [0, 1, 2, 3] },
    { pos: 'RN', start: 540, end: 780, days: [4] },
    { pos: 'Nurse Practitioner', start: 780, end: 1020, days: [4], skip: 0.7 },
    { pos: 'Medical Assistant', start: 540, end: 780, days: WEEKDAYS },
    {
      pos: 'Medical Assistant',
      start: 780,
      end: 1020,
      days: [0, 1, 2, 3],
      skip: 0.05,
    },
    { pos: 'Front Desk', start: 540, end: 1020, days: [0, 1, 2, 3] },
    { pos: 'Front Desk', start: 540, end: 780, days: [4] },
    { pos: 'Pharmacist', start: 600, end: 960, days: [0, 2] },
    { pos: 'Pharmacist', start: 600, end: 780, days: [4] },
  ],
  // Open every day 7 AM – 11 PM.
  urgent: [
    { pos: 'Physician', start: 420, end: 900, skip: 0.04 },
    { pos: 'Nurse Practitioner', start: 900, end: 1380, skip: 0.08 },
    { pos: 'RN', start: 420, end: 900, skip: 0.03 },
    { pos: 'RN', start: 900, end: 1380, skip: 0.06 },
    { pos: 'Medical Assistant', start: 480, end: 960, skip: 0.05 },
    { pos: 'Front Desk', start: 600, end: 1080, skip: 0.05 },
  ],
  // Open around the clock; weekend nights are the hardest to fill.
  ed: [
    { pos: 'Physician', start: 420, end: 1140, skip: 0.02 },
    { pos: 'Physician', start: 1140, end: 420, skip: 0.1 },
    { pos: 'RN', start: 420, end: 1140 },
    { pos: 'RN', start: 420, end: 1140, skip: 0.1 },
    { pos: 'RN', start: 1140, end: 420, days: WEEKDAYS, skip: 0.04 },
    { pos: 'RN', start: 1140, end: 420, days: [5, 6], skip: 0.3 },
    { pos: 'Medical Assistant', start: 480, end: 960, days: WEEKDAYS },
  ],
};

/** Seeded random numbers (mulberry32), so a run always gives the same data. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function assertLocalDatabase() {
  const url = process.env.DATABASE_URL ?? '';
  let host = '';
  try {
    host = new URL(url).hostname;
  } catch {
    // fall through
  }
  if (!['localhost', '127.0.0.1', '::1'].includes(host)) {
    console.error(
      'Refusing to seed: DATABASE_URL is not a localhost database. This script is for local testing only.',
    );
    process.exit(1);
  }
}

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function removeSeed(prisma: PrismaClient, orgId: string) {
  const users = await prisma.user.findMany({
    where: { supabaseId: { startsWith: SEED_PREFIX } },
    select: { id: true },
  });
  const ids = users.map((u) => u.id);
  const names = NEW_LOCATIONS.map((l) => l.name);
  const [locations, shifts] = await prisma.$transaction([
    // Cascades to their hours, members, shifts, requests and AI conversations.
    prisma.location.deleteMany({ where: { orgId, name: { in: names } } }),
    prisma.shift.deleteMany({ where: { createdById: { in: ids } } }),
    prisma.shiftRequest.deleteMany({
      where: {
        OR: [{ requesterId: { in: ids } }, { targetUserId: { in: ids } }],
      },
    }),
    prisma.locationMember.deleteMany({ where: { userId: { in: ids } } }),
    prisma.orgMember.deleteMany({ where: { userId: { in: ids } } }),
    // Cascades to positions, availability and days off.
    prisma.user.deleteMany({ where: { id: { in: ids } } }),
  ]);
  return {
    users: ids.length,
    locations: locations.count,
    shifts: shifts.count,
  };
}

async function main() {
  assertLocalDatabase();
  const orgId = arg('--org');
  const dryRun = process.argv.includes('--dry-run');
  const removeOnly = process.argv.includes('--remove');
  if (!orgId) {
    console.error(
      'Usage: npm run seed:demo -- --org <orgId> [--dry-run | --remove]',
    );
    process.exit(1);
  }
  const prisma = new PrismaClient();
  try {
    const org = await prisma.organization.findUnique({
      where: { id: orgId },
      select: { id: true, name: true, ownerId: true },
    });
    if (!org) throw new Error(`No organization ${orgId} in this database`);
    console.log(`Organization: ${org.name}`);

    if (removeOnly) {
      if (dryRun) return console.log('(dry run: nothing removed)');
      const r = await removeSeed(prisma, orgId);
      return console.log(
        `Removed ${r.users} people, ${r.locations} locations, ${r.shifts} shifts.`,
      );
    }

    // Emails already used by real accounts are left alone.
    const taken = new Set(
      (
        await prisma.user.findMany({
          where: {
            email: { in: PLAYERS.map((p) => email(p.handle)) },
            NOT: { supabaseId: { startsWith: SEED_PREFIX } },
          },
          select: { email: true },
        })
      ).map((u) => u.email),
    );
    const players = PLAYERS.filter((p) => {
      if (!taken.has(email(p.handle))) return true;
      console.log(
        `  skipping ${p.first} ${p.last}: ${email(p.handle)} is a real account`,
      );
      return false;
    });

    const main = await prisma.location.findFirst({
      where: { orgId, name: { notIn: NEW_LOCATIONS.map((l) => l.name) } },
      orderBy: { createdAt: 'asc' },
      select: { id: true, name: true, timezone: true, hours: true },
    });
    if (!main) throw new Error('The organization has no location to add to');
    if (!main.hours.length) {
      console.log(`  ${main.name} has no opening hours: giving it Mon–Fri 9–5`);
    }

    const positions = new Map(
      (
        await prisma.position.findMany({
          where: { orgId },
          select: { id: true, name: true },
        })
      ).map((p) => [p.name, p.id]),
    );
    const neededPositions = [
      ...new Set(PLAYERS.flatMap((p) => p.positions)),
    ].filter((n) => !positions.has(n));

    // ---- Plan everything in memory first.
    const rand = rng(20270102);
    const now = new Date();

    const siteIds: Record<Site, string> = {
      main: main.id,
      urgent: randomUUID(),
      ed: randomUUID(),
    };
    const tz: Record<Site, string> = {
      main: main.timezone || 'America/Los_Angeles',
      urgent: 'UTC',
      ed: 'UTC',
    };
    for (const l of NEW_LOCATIONS) {
      tz[l.site] = resolveTimezone({
        state: l.state,
        city: l.city,
        zip: l.zip,
      }).timezone;
    }
    const posId = (name: Pos) => positions.get(name) ?? `new:${name}`;
    const newPositionIds = new Map(
      neededPositions.map((n) => [n, randomUUID()]),
    );
    const positionIdOf = (name: Pos) => {
      const id = posId(name);
      return id.startsWith('new:') ? newPositionIds.get(name)! : id;
    };

    const people = players.map((p) => ({ ...p, id: randomUUID() }));
    const managerOf = (site: Site) =>
      people.find((p) => p.manages === site)?.id ?? org.ownerId;

    // Availability: wide enough for where they work; some never set theirs.
    const windows: Prisma.AvailabilityWindowCreateManyInput[] = [];
    const daysOff: Prisma.UnavailableDateCreateManyInput[] = [];
    const availabilitySet = new Set<string>();
    const offDays = new Map<string, Set<string>>();
    const today = dateKeyIn(now, tz.main);
    for (const p of people) {
      if (rand() < 0.25) continue;
      availabilitySet.add(p.id);
      const [days, from, to] = p.sites.includes('ed')
        ? [[0, 1, 2, 3, 4, 5, 6], 0, 1440]
        : p.sites.includes('urgent')
          ? [[0, 1, 2, 3, 4, 5, 6], 360, 1440]
          : [WEEKDAYS, 480, 1080];
      for (const weekday of days) {
        windows.push({
          userId: p.id,
          weekday,
          startMinute: from,
          endMinute: to,
        });
      }
      const off = new Set<string>();
      for (let k = 0; k < 2; k++)
        off.add(addDays(today, 2 + Math.floor(rand() * 14)));
      offDays.set(p.id, off);
      for (const date of off) {
        daysOff.push({
          userId: p.id,
          date,
          note: rand() < 0.5 ? 'Appointment' : null,
        });
      }
    }

    // Shifts.
    type PlannedShift = Prisma.ShiftCreateManyInput & {
      id: string;
      startsAt: Date;
      endsAt: Date;
      site: Site;
    };
    const shifts: PlannedShift[] = [];
    const busy = new Map<string, [number, number][]>();
    const weekly = new Map<string, number>();
    const free = (userId: string, s: number, e: number) =>
      !(busy.get(userId) ?? []).some(([a, b]) => a < e && b > s);

    for (const site of ['main', 'urgent', 'ed'] as Site[]) {
      const zone = tz[site];
      const first = addDays(dateKeyIn(now, zone), -DAYS_BACK);
      const last = addDays(dateKeyIn(now, zone), DAYS_AHEAD);
      for (let day = first; day <= last; day = addDays(day, 1)) {
        const weekday = weekdayOf(day);
        const week = startOfWeek(day);
        for (const slot of SLOTS[site]) {
          if (slot.days && !slot.days.includes(weekday)) continue;
          if (!slot.days && site === 'main' && weekday > 4) continue;
          if (rand() < (slot.skip ?? 0)) continue;
          const startsAt = zonedToUtc(day, slot.start, zone);
          const endsAt =
            slot.end > slot.start
              ? zonedToUtc(day, slot.end, zone)
              : zonedToUtc(addDays(day, 1), slot.end, zone);
          const s = startsAt.getTime();
          const e = endsAt.getTime();
          const hours = (e - s) / HOUR;
          // Whoever qualifies, is free, and has the fewest hours this week.
          const pool = people
            .filter(
              (p) => p.sites.includes(site) && p.positions.includes(slot.pos),
            )
            .filter((p) => free(p.id, s, e))
            .filter((p) => {
              const onDayOff = offDays.get(p.id)?.has(day);
              return !onDayOff || rand() < 0.12; // a few land on a day off: conflicts to review
            })
            .filter(
              (p) =>
                (weekly.get(`${p.id}:${week}`) ?? 0) + hours <=
                (p.workhorse ? 52 : 40),
            )
            .sort(
              (a, b) =>
                (weekly.get(`${a.id}:${week}`) ?? 0) -
                  (a.workhorse ? 14 : 0) -
                  ((weekly.get(`${b.id}:${week}`) ?? 0) -
                    (b.workhorse ? 14 : 0)) || rand() - 0.5,
            );
          const assignee = rand() < 0.03 ? undefined : pool[0];
          if (assignee) {
            busy.set(assignee.id, [...(busy.get(assignee.id) ?? []), [s, e]]);
            weekly.set(
              `${assignee.id}:${week}`,
              (weekly.get(`${assignee.id}:${week}`) ?? 0) + hours,
            );
          }
          const past = s < now.getTime();
          const ahead = (s - now.getTime()) / DAY;
          const cancelled = past && rand() < 0.03;
          const status = cancelled
            ? 'cancelled'
            : past || ahead <= 7 || rand() < 0.2
              ? 'published'
              : 'draft';
          shifts.push({
            id: randomUUID(),
            site,
            orgId,
            locationId: siteIds[site],
            userId: assignee?.id ?? null,
            positionId: positionIdOf(slot.pos),
            startsAt,
            endsAt,
            status,
            cancelledAt: cancelled ? new Date(s - DAY) : null,
            noShowAt:
              status === 'published' && assignee && past && rand() < 0.025
                ? new Date(s + 30 * 60_000)
                : null,
            createdById: managerOf(site),
            createdAt: new Date(Math.min(s - 10 * DAY, now.getTime())),
          });
        }
      }
    }

    // Requests on published, assigned shifts: every type and state.
    const requests: Prisma.ShiftRequestCreateManyInput[] = [];
    // Its own stream: outcomes shouldn't depend on which shifts were picked.
    const roll = rng(7);
    const used = new Set<string>();
    const candidates = shifts.filter(
      (s) =>
        s.status === 'published' &&
        s.userId &&
        !s.noShowAt &&
        s.startsAt.getTime() > now.getTime() - 95 * DAY,
    );
    const pickRoll = <T>(xs: T[]) => xs[Math.floor(roll() * xs.length)];
    for (const s of candidates) {
      // More on upcoming shifts, so there are requests waiting to be answered.
      const upcomingShift = s.startsAt.getTime() > now.getTime();
      if (used.has(s.id) || rand() > (upcomingShift ? 0.25 : 0.07)) continue;
      const start = s.startsAt.getTime();
      const createdAt = new Date(
        Math.min(start - (2 + roll() * 10) * DAY, now.getTime() - HOUR),
      );
      const type = pickRoll([
        'time_off',
        'time_off',
        'time_change',
        'swap',
      ] as const);
      const upcoming = start > now.getTime();
      let target: PlannedShift | undefined;
      if (type === 'swap') {
        target = candidates.find(
          (t) =>
            !used.has(t.id) &&
            t.id !== s.id &&
            t.locationId === s.locationId &&
            t.positionId === s.positionId &&
            t.userId !== s.userId &&
            Math.abs(t.startsAt.getTime() - start) < 7 * DAY,
        );
        if (!target) continue;
      }
      // Upcoming ones are mostly still open; past ones were all settled.
      const r = roll();
      const status = upcoming
        ? r < 0.55
          ? type === 'swap' && roll() < 0.5
            ? 'awaiting_coworker'
            : 'pending'
          : r < 0.8
            ? 'approved'
            : r < 0.9
              ? 'denied'
              : 'cancelled'
        : type === 'swap' && r < 0.1
          ? 'declined'
          : r < 0.62
            ? 'approved'
            : r < 0.84
              ? 'denied'
              : 'cancelled';
      const decided = status === 'approved' || status === 'denied';
      const decidedAt = decided
        ? new Date(
            Math.min(
              createdAt.getTime() + (1 + roll() * 60) * HOUR,
              now.getTime() - 60_000,
            ),
          )
        : null;
      used.add(s.id);
      if (target) used.add(target.id);
      requests.push({
        orgId,
        locationId: s.locationId,
        type,
        status,
        shiftId: s.id,
        requesterId: s.userId!,
        reason:
          type === 'time_off'
            ? pickRoll(['Family event', 'Not feeling well', 'Travel', null])
            : null,
        proposedStartsAt:
          type === 'time_change' ? new Date(start + HOUR) : null,
        proposedEndsAt:
          type === 'time_change' ? new Date(s.endsAt.getTime() + HOUR) : null,
        targetShiftId: target?.id ?? null,
        targetUserId: target?.userId ?? null,
        coworkerRespondedAt:
          target && status !== 'awaiting_coworker' && status !== 'cancelled'
            ? new Date(createdAt.getTime() + HOUR)
            : null,
        decidedById: decided ? managerOf(s.site) : null,
        decidedAt,
        createdAt,
      });
      // Approved time off opens the shift, as approving does in the app.
      if (type === 'time_off' && status === 'approved') s.userId = null;
    }

    const count = (f: (s: PlannedShift) => boolean) => shifts.filter(f).length;
    console.log(
      [
        `People: ${people.length} (${people.filter((p) => p.manages).length} managers)`,
        `Locations: ${main.name} (existing) + ${NEW_LOCATIONS.map((l) => `${l.name} (${tz[l.site]})`).join(', ')}`,
        `Positions to add: ${neededPositions.join(', ') || 'none'}`,
        `Shifts: ${shifts.length} — published ${count((s) => s.status === 'published')}, draft ${count((s) => s.status === 'draft')}, cancelled ${count((s) => s.status === 'cancelled')}, open ${count((s) => s.status === 'published' && !s.userId)}, no-shows ${count((s) => !!s.noShowAt)}`,
        `Requests: ${requests.length} — ${['awaiting_coworker', 'pending', 'approved', 'denied', 'declined', 'cancelled'].map((st) => `${st} ${requests.filter((r) => r.status === st).length}`).join(', ')}`,
        `Availability set: ${availabilitySet.size} people, ${daysOff.length} upcoming days off`,
      ].join('\n'),
    );
    if (dryRun) return console.log('\n(dry run: nothing written)');

    // ---- Write.
    const removed = await removeSeed(prisma, orgId);
    if (removed.users)
      console.log(`\nRemoved the previous seed (${removed.users} people).`);
    await prisma.$transaction(
      async (tx) => {
        if (newPositionIds.size) {
          await tx.position.createMany({
            data: [...newPositionIds].map(([name, id]) => ({
              id,
              orgId,
              name,
              color: '#64748B',
            })),
          });
        }
        if (!main.hours.length) {
          await tx.locationHours.createMany({
            data: WEEKDAYS.map((weekday) => ({
              locationId: main.id,
              weekday,
              startMinute: 540,
              endMinute: 1020,
            })),
          });
        }
        for (const l of NEW_LOCATIONS) {
          await tx.location.create({
            data: {
              id: siteIds[l.site],
              orgId,
              name: l.name,
              address: l.address,
              city: l.city,
              state: l.state,
              zip: l.zip,
              timezone: tz[l.site],
              hours: {
                create: l.hours.map(([startMinute, endMinute], weekday) => ({
                  weekday,
                  startMinute,
                  endMinute,
                })),
              },
            },
          });
        }
        await tx.user.createMany({
          data: people.map((p, i) => ({
            id: p.id,
            supabaseId: `${SEED_PREFIX}${p.handle}`,
            firstName: p.first,
            lastName: p.last,
            email: email(p.handle),
            phoneNumber: `+1555010${String(i).padStart(4, '0')}`,
            emailVerified: true,
            niaOnboarding: 'join',
            availabilitySetAt: availabilitySet.has(p.id)
              ? new Date(now.getTime() - 30 * DAY)
              : null,
          })),
        });
        await tx.orgMember.createMany({
          data: people.map((p) => ({ orgId, userId: p.id, role: 'member' })),
        });
        await tx.locationMember.createMany({
          data: people.flatMap((p) =>
            p.sites.map((site) => ({
              locationId: siteIds[site],
              userId: p.id,
              role: p.manages === site ? 'manager' : 'staff',
            })),
          ),
        });
        await tx.memberPosition.createMany({
          data: people.flatMap((p) =>
            p.positions.map((name) => ({
              positionId: positionIdOf(name),
              userId: p.id,
            })),
          ),
        });
        await tx.availabilityWindow.createMany({ data: windows });
        await tx.unavailableDate.createMany({ data: daysOff });
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        await tx.shift.createMany({ data: shifts.map(({ site, ...s }) => s) });
        await tx.shiftRequest.createMany({ data: requests });
      },
      { timeout: 120_000 },
    );
    console.log(
      '\nDone. Open the Analytics page (Last 30 or 90 days) to see it.',
    );
  } finally {
    await prisma.$disconnect();
  }
}

function email(handle: string) {
  return `zohaib.m.ahmad+${handle}@gmail.com`;
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
