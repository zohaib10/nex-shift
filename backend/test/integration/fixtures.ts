import { randomUUID } from 'crypto';
import type { PrismaService } from '../../src/prisma/prisma.service';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

async function user(db: PrismaService, tag: string, first: string) {
  const id = randomUUID();
  return db.user.create({
    data: {
      id,
      supabaseId: `sb-${id}`,
      firstName: first,
      lastName: tag,
      email: `${first.toLowerCase()}.${tag}@example.test`,
      phoneNumber: '555-0100',
      emailVerified: true,
      hiddenDashboardCards: ['coverage'],
      availabilitySetAt: new Date(),
    },
  });
}

/**
 * A clinic with everything a member can be tied to, built around `staff`,
 * the person who deletes their account. `owner` owns the org, `admin` could
 * take it over, `manager` runs location 1, `coworker` works the same
 * position. A second, unrelated org (owned by `outsider`) must never change.
 */
export async function seedClinic(db: PrismaService) {
  const tag = randomUUID().slice(0, 8);
  const now = Date.now();
  const [owner, admin, manager, staff, coworker, outsider] = await Promise.all(
    ['Olivia', 'Adam', 'Mia', 'Sam', 'Cara', 'Xavi'].map((n) =>
      user(db, tag, n),
    ),
  );

  const org = await db.organization.create({
    data: { name: `North Clinic ${tag}`, type: 'clinic', ownerId: owner.id },
  });
  const [loc1, loc2] = await Promise.all(
    ['Main St', 'Elm St'].map((name) =>
      db.location.create({
        data: { orgId: org.id, name, timezone: 'America/New_York' },
      }),
    ),
  );
  await db.locationHours.create({
    data: {
      locationId: loc1.id,
      weekday: 0,
      startMinute: 480,
      endMinute: 1020,
    },
  });
  await db.orgMember.createMany({
    data: [
      { orgId: org.id, userId: owner.id, role: 'owner' },
      { orgId: org.id, userId: admin.id, role: 'admin' },
      { orgId: org.id, userId: manager.id, role: 'member' },
      { orgId: org.id, userId: staff.id, role: 'member' },
      { orgId: org.id, userId: coworker.id, role: 'member' },
    ],
  });
  await db.locationMember.createMany({
    data: [
      { locationId: loc1.id, userId: manager.id, role: 'manager' },
      { locationId: loc1.id, userId: staff.id, role: 'staff' },
      { locationId: loc2.id, userId: staff.id, role: 'staff' },
      { locationId: loc1.id, userId: coworker.id, role: 'staff' },
    ],
  });
  const rn = await db.position.create({
    data: { orgId: org.id, name: 'RN', color: '#3B82F6' },
  });
  await db.memberPosition.createMany({
    data: [
      { positionId: rn.id, userId: staff.id },
      { positionId: rn.id, userId: coworker.id },
    ],
  });

  // Personal data that belongs only to `staff`.
  await db.availabilityWindow.create({
    data: { userId: staff.id, weekday: 1, startMinute: 540, endMinute: 1020 },
  });
  await db.unavailableDate.create({
    data: { userId: staff.id, date: '2027-01-01', note: 'Holiday' },
  });
  await db.emailVerificationCode.create({
    data: {
      userId: staff.id,
      codeHash: 'hash',
      expiresAt: new Date(now + HOUR),
    },
  });
  await db.passwordResetToken.create({
    data: {
      userId: staff.id,
      token: `reset-${tag}`,
      expiresAt: new Date(now + HOUR),
    },
  });

  const shift = (
    userId: string | null,
    start: number,
    hours: number,
    status = 'published',
  ) =>
    db.shift.create({
      data: {
        orgId: org.id,
        locationId: loc1.id,
        userId,
        positionId: rn.id,
        startsAt: new Date(now + start),
        endsAt: new Date(now + start + hours * HOUR),
        status,
        createdById: manager.id,
      },
    });
  const shifts = {
    past: await shift(staff.id, -2 * DAY, 8),
    inProgress: await shift(staff.id, -1 * HOUR, 4),
    futurePublished: await shift(staff.id, 1 * DAY, 8),
    futureDraft: await shift(staff.id, 2 * DAY, 8, 'draft'),
    futureCancelled: await shift(staff.id, 3 * DAY, 8, 'cancelled'),
    coworkerFuture: await shift(coworker.id, 1 * DAY + 2 * HOUR, 8),
    open: await shift(null, 4 * DAY, 8),
  };
  // A shift `staff` created themselves (createdById must survive deletion).
  const createdByStaff = await db.shift.create({
    data: {
      orgId: org.id,
      locationId: loc1.id,
      userId: coworker.id,
      startsAt: new Date(now + 5 * DAY),
      endsAt: new Date(now + 5 * DAY + 8 * HOUR),
      status: 'published',
      createdById: staff.id,
    },
  });

  const request = (data: {
    type: string;
    status: string;
    shiftId: string;
    requesterId: string;
    targetShiftId?: string;
    targetUserId?: string;
    decidedById?: string;
  }) =>
    db.shiftRequest.create({
      data: { orgId: org.id, locationId: loc1.id, ...data },
    });
  const requests = {
    staffTimeOff: await request({
      type: 'time_off',
      status: 'pending',
      shiftId: shifts.futurePublished.id,
      requesterId: staff.id,
    }),
    swapToStaff: await request({
      type: 'swap',
      status: 'awaiting_coworker',
      shiftId: shifts.coworkerFuture.id,
      requesterId: coworker.id,
      targetShiftId: shifts.futurePublished.id,
      targetUserId: staff.id,
    }),
    staffHistory: await request({
      type: 'time_change',
      status: 'approved',
      shiftId: shifts.past.id,
      requesterId: staff.id,
      decidedById: manager.id,
    }),
    unrelated: await request({
      type: 'time_off',
      status: 'pending',
      shiftId: shifts.coworkerFuture.id,
      requesterId: coworker.id,
    }),
  };

  const invite = (
    email: string,
    status: string,
    acceptedByUserId: string | null,
  ) =>
    db.memberRequest.create({
      data: {
        orgId: org.id,
        locationId: loc2.id,
        email,
        invitedById: owner.id,
        role: 'staff',
        status,
        token: randomUUID(),
        expiresAt: new Date(now + 7 * DAY),
        acceptedByUserId,
      },
    });
  const invites = {
    acceptedByStaff: await invite(staff.email, 'accepted', staff.id),
    pendingToStaff: await invite(staff.email, 'pending', null),
    acceptedByCoworker: await invite(coworker.email, 'accepted', coworker.id),
  };

  // The unrelated organization.
  const otherOrg = await db.organization.create({
    data: { name: `South Clinic ${tag}`, type: 'clinic', ownerId: outsider.id },
  });
  const otherLoc = await db.location.create({
    data: { orgId: otherOrg.id, name: 'Harbor', timezone: 'America/Chicago' },
  });
  await db.orgMember.create({
    data: { orgId: otherOrg.id, userId: outsider.id, role: 'owner' },
  });
  await db.locationMember.create({
    data: { locationId: otherLoc.id, userId: outsider.id, role: 'manager' },
  });
  await db.shift.create({
    data: {
      orgId: otherOrg.id,
      locationId: otherLoc.id,
      userId: outsider.id,
      startsAt: new Date(now + DAY),
      endsAt: new Date(now + DAY + 8 * HOUR),
      status: 'published',
      createdById: outsider.id,
    },
  });

  return {
    tag,
    owner,
    admin,
    manager,
    staff,
    coworker,
    outsider,
    org,
    loc1,
    loc2,
    rn,
    shifts,
    createdByStaff,
    requests,
    invites,
    otherOrg,
    otherLoc,
  };
}

export type Clinic = Awaited<ReturnType<typeof seedClinic>>;

/**
 * Every row in the database that has nothing to do with `userId`: other
 * people, both organizations, and records not involving them. Deleting that
 * user must leave this exactly as it was.
 */
export async function snapshotExcept(
  db: PrismaService,
  userId: string,
  theirShiftIds?: string[],
) {
  // Pass the ids taken before a deletion: afterwards some of their shifts are unassigned.
  theirShiftIds ??= (
    await db.shift.findMany({ where: { userId }, select: { id: true } })
  ).map((s) => s.id);
  const order = { orderBy: { id: 'asc' as const } };
  return {
    theirShiftIds,
    users: await db.user.findMany({ where: { id: { not: userId } }, ...order }),
    organizations: await db.organization.findMany(order),
    locations: await db.location.findMany(order),
    locationHours: await db.locationHours.findMany(order),
    positions: await db.position.findMany(order),
    orgMembers: await db.orgMember.findMany({
      where: { userId: { not: userId } },
      ...order,
    }),
    locationMembers: await db.locationMember.findMany({
      where: { userId: { not: userId } },
      ...order,
    }),
    memberPositions: await db.memberPosition.findMany({
      where: { userId: { not: userId } },
      ...order,
    }),
    availability: await db.availabilityWindow.findMany({
      where: { userId: { not: userId } },
      ...order,
    }),
    shifts: await db.shift.findMany({
      where: { id: { notIn: theirShiftIds } },
      ...order,
    }),
    shiftRequests: await db.shiftRequest.findMany({
      where: {
        requesterId: { not: userId },
        OR: [{ targetUserId: null }, { targetUserId: { not: userId } }],
      },
      ...order,
    }),
    invites: await db.memberRequest.findMany({
      where: {
        OR: [{ acceptedByUserId: null }, { acceptedByUserId: { not: userId } }],
      },
      ...order,
    }),
  };
}
