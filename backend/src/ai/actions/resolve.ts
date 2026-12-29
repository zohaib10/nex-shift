import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { z } from 'zod';
import { zonedToUtc } from '../../common/zoned-time';
import { OPEN_REQUEST_STATUSES } from '../../shifts/shift-request';
import { personName, when } from '../tools/tool-context';
import type { AiToolDeps } from '../tools/tool-deps';
import type { ActionContext } from './action';

/** "HH:MM", 24-hour, local time. */
export const clockInput = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
  .describe('24-hour local time, HH:MM (for example 09:00 or 17:30)');

export const dayInput = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .describe('A day, YYYY-MM-DD, in local time');

export const WEEKDAY_NAMES = [
  'Mon',
  'Tue',
  'Wed',
  'Thu',
  'Fri',
  'Sat',
  'Sun',
] as const;
export const weekdayInput = z.enum(WEEKDAY_NAMES);

export const minuteOf = (clock: string) => {
  const [h, m] = clock.split(':').map(Number);
  return h * 60 + m;
};

/** A local day and clock times as instants; an end at or before the start means the next day. */
export function localWindow(
  day: string,
  start: string,
  end: string,
  tz: string,
) {
  const s = minuteOf(start);
  let e = minuteOf(end);
  if (e <= s) e += 1440;
  const startsAt = zonedToUtc(day, s, tz);
  const endsAt = zonedToUtc(day, e, tz);
  if (isNaN(startsAt.getTime())) {
    throw new BadRequestException('Dates must be real days, as YYYY-MM-DD');
  }
  return { startsAt, endsAt };
}

export function requireOrg(ctx: ActionContext): string {
  if (!ctx.orgId) {
    throw new BadRequestException(
      'Pick an organization in the app first, then ask again.',
    );
  }
  return ctx.orgId;
}

export function requireLocation(ctx: ActionContext) {
  const orgId = requireOrg(ctx);
  if (!ctx.locationId) {
    throw new BadRequestException(
      'Pick a location in the app first, then ask again.',
    );
  }
  return { orgId, locationId: ctx.locationId };
}

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

/**
 * One person (or position, or location) by name. A full exact match wins,
 * then an exact first name, then a partial match. Several matches is an
 * error the model must ask the person about, never a guess.
 */
export function pickOne<T>(
  items: T[],
  label: (t: T) => string,
  query: string,
  what: { noun: string; where: string },
): T {
  const q = norm(query);
  const tiers = [
    items.filter((i) => norm(label(i)) === q),
    items.filter((i) => norm(label(i)).split(' ')[0] === q),
    items.filter((i) => norm(label(i)).includes(q)),
  ];
  for (const found of tiers) {
    if (found.length === 1) return found[0];
    if (found.length > 1) {
      const names = found.slice(0, 6).map(label).join(', ');
      throw new BadRequestException(
        `More than one ${what.noun} matches "${query}": ${names}. Ask the person which one they mean.`,
      );
    }
  }
  throw new NotFoundException(
    `No ${what.noun} called "${query}" ${what.where}.`,
  );
}

/** Someone who can be scheduled at the conversation's location. */
export async function rosterPerson(
  deps: AiToolDeps,
  orgId: string,
  locationId: string,
  name: string,
) {
  const roster = await deps.shifts.roster(orgId, locationId);
  const p = pickOne(roster, (r) => personName(r) ?? '', name, {
    noun: 'person',
    where: 'can be scheduled at this location',
  });
  return { ...p, name: personName(p) ?? 'Someone' };
}

/** A member of the organization (admins only: listMembers is their list). */
export async function orgMember(deps: AiToolDeps, orgId: string, name: string) {
  const members = await deps.members.listMembers(orgId);
  const m = pickOne(members, (r) => personName(r) ?? '', name, {
    noun: 'member',
    where: 'is in this organization',
  });
  return { ...m, name: personName(m) ?? 'Someone' };
}

export async function position(deps: AiToolDeps, orgId: string, name: string) {
  const positions = await deps.positions.list(orgId);
  return pickOne(positions, (p) => p.name, name, {
    noun: 'position',
    where: 'exists in this organization',
  });
}

/** The organization's locations the person can see (all of them for admins). */
export async function visibleLocations(deps: AiToolDeps, ctx: ActionContext) {
  const orgId = requireOrg(ctx);
  const orgs = await deps.organizations.getUserOrgs(ctx.userId);
  const org = orgs.find((o) => o.id === orgId);
  if (!org) throw new NotFoundException('Organization not found');
  return org.locations;
}

/**
 * A shift in the organization, to describe a proposed change. The domain
 * service checks access again when the change runs; callers check here
 * whose shift it is or that the person manages its location.
 */
export async function loadShift(
  deps: AiToolDeps,
  orgId: string,
  shiftId: string,
) {
  const shift = await deps.prisma.shift.findFirst({
    where: { id: shiftId, orgId },
    select: {
      id: true,
      locationId: true,
      userId: true,
      positionId: true,
      startsAt: true,
      endsAt: true,
      status: true,
      responseStatus: true,
      user: { select: { firstName: true, lastName: true } },
      position: { select: { name: true } },
      location: { select: { name: true, timezone: true } },
    },
  });
  if (!shift) throw new NotFoundException('Shift not found');
  const tz = shift.location.timezone || 'UTC';
  const w = when(shift.startsAt, shift.endsAt, tz);
  return {
    ...shift,
    orgId,
    tz,
    assignee: personName(shift.user),
    /** "Mon, Jan 5, 9:00 AM – 5:00 PM" */
    label: `${w.day}, ${w.time}`,
    localDate: w.date,
  };
}

/** A shift at the conversation's location that the person manages. */
export async function managedShift(
  deps: AiToolDeps,
  ctx: ActionContext,
  shiftId: string,
) {
  const { orgId, locationId } = requireLocation(ctx);
  const shift = await loadShift(deps, orgId, shiftId);
  if (shift.locationId !== locationId) {
    throw new NotFoundException('Shift not found at this location');
  }
  await deps.access.assertCanManageLocation(orgId, locationId, ctx.userId);
  return shift;
}

/** One of the person's own shifts in the organization. */
export async function ownShift(
  deps: AiToolDeps,
  ctx: ActionContext,
  shiftId: string,
) {
  const orgId = requireOrg(ctx);
  const shift = await loadShift(deps, orgId, shiftId);
  if (shift.userId !== ctx.userId) {
    throw new NotFoundException('Shift not found');
  }
  if (ctx.locationId && shift.locationId !== ctx.locationId) {
    throw new NotFoundException('Shift not found at this location');
  }
  return shift;
}

/** A request the person can see (theirs, a swap asked of them, or one they manage). */
export async function visibleRequest(
  deps: AiToolDeps,
  ctx: ActionContext,
  requestId: string,
) {
  const orgId = requireOrg(ctx);
  const requests = await deps.requests.list(
    orgId,
    ctx.userId,
    ctx.locationId ?? undefined,
  );
  const r = requests.find((x) => x.id === requestId);
  if (!r) throw new NotFoundException('Request not found');
  return r;
}

/** The signed-in person's name, for services that record who acted. */
export async function actor(deps: AiToolDeps, userId: string) {
  const u = await deps.prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, firstName: true, lastName: true },
  });
  if (!u) throw new ForbiddenException();
  return u;
}

export const REQUEST_LABEL: Record<string, string> = {
  time_off: 'time off',
  time_change: 'time change',
  swap: 'swap',
};

/**
 * One of the person's own shifts that a request can be made on: published,
 * not started, and without an open request already (the service checks the
 * same again when the request is made).
 */
export async function requestableShift(
  deps: AiToolDeps,
  ctx: ActionContext,
  shiftId: string,
) {
  const shift = await ownShift(deps, ctx, shiftId);
  if (shift.status !== 'published') {
    throw new BadRequestException('Only published shifts can be changed');
  }
  if (shift.startsAt <= new Date()) {
    throw new BadRequestException(
      "That shift has started, so it can't be changed",
    );
  }
  const open = await deps.prisma.shiftRequest.findFirst({
    where: {
      status: { in: OPEN_REQUEST_STATUSES },
      OR: [{ shiftId: shift.id }, { targetShiftId: shift.id }],
    },
    select: { id: true },
  });
  if (open) {
    throw new BadRequestException('This shift already has a pending request');
  }
  return shift;
}
