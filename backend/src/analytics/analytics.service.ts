import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { conflictsWithAvailability } from '../availability/availability-check';
import {
  addDays,
  dateKeyIn,
  describeShiftTime,
  weekdayOf,
} from '../common/zoned-time';
import { OrgAccessService } from '../organizations/org-access.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  breakdown,
  bucketsOf,
  changePct,
  changePts,
  coverageAt,
  daysIn,
  emptyCoverage,
  fetchSpan,
  granularityFor,
  heatCells,
  hours,
  isScheduled,
  noShows,
  overtimeWeeks,
  previousRange,
  rate,
  round1,
  scheduledByBucket,
  scheduledMinutes,
  scheduledMinutesBy,
  startingIn,
  utcBounds,
  weeklyMinutes,
  windowIn,
  type CalcLocation,
  type CalcShift,
  type Coverage,
} from './analytics-calc';
import { buildInsights, weekdayCounts } from './analytics-insights';
import { isType, requestStats, zeroTypes } from './analytics-requests';
import type {
  AnalyticsMeta,
  ConflictRow,
  DayRange,
  LocationRow,
  OverviewResponse,
  PersonRow,
  PositionHours,
  RequestsResponse,
  SchedulingResponse,
  TeamResponse,
} from './analytics.types';

/** Longest range the routes accept, in days between `from` and `to`. */
export const MAX_ANALYTICS_DAYS = 366;
/** The potential-overtime line: scheduled hours in one Monday–Sunday week. */
export const OVERTIME_HOURS = 40;
/** How far ahead "upcoming conflicts" look. */
const CONFLICT_DAYS = 14;
const MAX_ROWS = 50;

export interface AnalyticsQuery {
  range: DayRange;
  /** One of the caller's locations; all of them when missing. */
  locationId?: string;
  /** A position id, or "none" for shifts without one. */
  positionId?: string;
}

interface Loaded {
  meta: AnalyticsMeta;
  locs: CalcLocation[];
  byId: Map<string, CalcLocation>;
  shifts: CalcShift[];
  positionNames: Map<string, string>;
  now: Date;
}

const personName = (u: { firstName: string | null; lastName: string | null }) =>
  [u.firstName, u.lastName].filter(Boolean).join(' ') || 'Unnamed';

/**
 * Workforce analytics for owners, admins and managers, computed from the
 * shifts, opening hours and requests as stored now (see analytics-calc.ts
 * for the rules). Everything is limited to the locations the caller manages,
 * checked here on every call; "all locations" never widens that. One
 * bounded query per table per request, no per-row queries.
 */
@Injectable()
export class AnalyticsService {
  constructor(
    private prisma: PrismaService,
    private access: OrgAccessService,
  ) {}

  /** Locations the caller manages (all for admins), narrowed to `locationId`. 403 for staff. */
  private async scope(orgId: string, userId: string, locationId?: string) {
    const role = await this.access.getOrgRole(orgId, userId);
    const managed = await this.access.managedLocationIds(orgId, userId, role);
    if (!managed.length) {
      throw new ForbiddenException(
        'Only admins and managers can see analytics',
      );
    }
    if (locationId && !managed.includes(locationId)) {
      throw new NotFoundException('Location not found');
    }
    const rows = await this.prisma.location.findMany({
      where: { orgId, id: { in: locationId ? [locationId] : managed } },
      select: {
        id: true,
        name: true,
        timezone: true,
        hours: {
          select: { weekday: true, startMinute: true, endMinute: true },
        },
      },
      orderBy: { name: 'asc' },
    });
    return rows.map((l): CalcLocation => ({
      id: l.id,
      name: l.name,
      tz: l.timezone || 'UTC',
      hours: l.hours,
    }));
  }

  private positionWhere(positionId?: string) {
    if (!positionId) return {};
    return { positionId: positionId === 'none' ? null : positionId };
  }

  private async load(
    orgId: string,
    userId: string,
    q: AnalyticsQuery,
  ): Promise<Loaded> {
    const locs = await this.scope(orgId, userId, q.locationId);
    const positions = await this.prisma.position.findMany({
      where: { orgId },
      select: { id: true, name: true },
    });
    if (
      q.positionId &&
      q.positionId !== 'none' &&
      !positions.some((p) => p.id === q.positionId)
    ) {
      throw new NotFoundException('Position not found');
    }
    const { lo, hi } = utcBounds(fetchSpan(q.range));
    const shifts = await this.prisma.shift.findMany({
      where: {
        orgId,
        locationId: { in: locs.map((l) => l.id) },
        startsAt: { lt: hi },
        endsAt: { gt: lo },
        ...this.positionWhere(q.positionId),
      },
      select: {
        id: true,
        locationId: true,
        userId: true,
        positionId: true,
        startsAt: true,
        endsAt: true,
        status: true,
        noShowAt: true,
      },
    });
    return {
      meta: {
        range: q.range,
        previous: previousRange(q.range),
        granularity: granularityFor(q.range),
        locations: locs.map((l) => ({
          id: l.id,
          name: l.name,
          hasHours: l.hours.length > 0,
        })),
        positionId: q.positionId ?? null,
      },
      locs,
      byId: new Map(locs.map((l) => [l.id, l])),
      shifts,
      positionNames: new Map(positions.map((p) => [p.id, p.name])),
      now: new Date(),
    };
  }

  private coverage(d: Loaded, r: DayRange): Coverage {
    const total = emptyCoverage();
    for (const loc of d.locs) coverageAt(loc, d.shifts, r, total);
    return total;
  }

  private hoursByPosition(d: Loaded): PositionHours[] {
    const by = scheduledMinutesBy(
      d.shifts,
      d.byId,
      d.meta.range,
      (s) => s.positionId,
    );
    return [...by.entries()]
      .map(([id, m]) => ({
        id,
        name: id
          ? (d.positionNames.get(id) ?? 'Deleted position')
          : 'No position',
        hours: hours(m),
      }))
      .sort((a, b) => b.hours - a.hours);
  }

  private overtimePeople(d: Loaded) {
    return overtimeWeeks(
      weeklyMinutes(d.shifts, d.byId, d.meta.range),
      OVERTIME_HOURS,
    );
  }

  async overview(
    orgId: string,
    userId: string,
    q: AnalyticsQuery,
  ): Promise<OverviewResponse> {
    const d = await this.load(orgId, userId, q);
    const { range, previous } = d.meta;
    const inRange = startingIn(d.shifts, d.byId, range);
    const inPrevious = startingIn(d.shifts, d.byId, previous);

    const scheduled = scheduledMinutes(d.shifts, d.byId, range);
    const scheduledBefore = scheduledMinutes(d.shifts, d.byId, previous);
    const cov = this.coverage(d, range);
    const covBefore = this.coverage(d, previous);
    const coverage = rate(cov.covered, cov.eligible);
    const coverageBefore = rate(covBefore.covered, covBefore.eligible);
    const open = breakdown(inRange).open;
    const previousBreakdown = breakdown(inPrevious);
    const ns = noShows(inRange, d.now);
    const nsBefore = noShows(inPrevious, d.now);
    const noShowRate = rate(ns.noShows, ns.eligible);
    const noShowBefore = rate(nsBefore.noShows, nsBefore.eligible);

    const buckets = bucketsOf(range, d.meta.granularity);
    const prevBuckets = buckets.map((b) => {
      const offset = daysIn({ from: range.from, to: b.from }) - 1;
      const from = addDays(previous.from, offset);
      const to = addDays(from, daysIn(b) - 1);
      return { from, to: to < previous.to ? to : previous.to };
    });
    const current = scheduledByBucket(d.shifts, d.byId, buckets);
    const before = scheduledByBucket(d.shifts, d.byId, prevBuckets);

    const pendingRequests = await this.prisma.shiftRequest.count({
      where: {
        orgId,
        locationId: { in: d.locs.map((l) => l.id) },
        status: 'pending',
        ...(q.positionId ? { shift: this.positionWhere(q.positionId) } : {}),
      },
    });
    const overtime = this.overtimePeople(d);

    return {
      ...d.meta,
      kpis: {
        scheduledHours: {
          value: hours(scheduled),
          previous: hours(scheduledBefore),
          changePct: changePct(scheduled, scheduledBefore),
        },
        coverage: {
          value: coverage,
          previous: coverageBefore,
          changePts: changePts(coverage, coverageBefore),
          coveredHours: hours(cov.covered),
          operatingHours: hours(cov.eligible),
        },
        unassigned: {
          value: open,
          previous: previousBreakdown.open,
          // Nothing published before: there's nothing to compare with.
          change:
            previousBreakdown.total - previousBreakdown.draft > 0
              ? open - previousBreakdown.open
              : null,
        },
        noShowRate: {
          value: noShowRate,
          previous: noShowBefore,
          changePts: changePts(noShowRate, noShowBefore),
          noShows: ns.noShows,
          eligible: ns.eligible,
        },
      },
      hoursOverTime: buckets.map((b, i) => ({
        from: b.from,
        to: b.to,
        previousFrom: prevBuckets[i].from,
        previousTo: prevBuckets[i].to,
        current: hours(current[i]),
        previous: hours(before[i]),
      })),
      breakdown: breakdown(inRange),
      hoursByPosition: this.hoursByPosition(d),
      heatmap: heatCells(cov),
      insights: buildInsights({
        coverage: cov,
        weekdayCounts: weekdayCounts(daysIn(range), weekdayOf(range.from)),
        coverageRate: coverage,
        previousCoverageRate: coverageBefore,
        locationCoverage: d.locs.map((l) => {
          const c = coverageAt(l, d.shifts, range);
          return { name: l.name, rate: rate(c.covered, c.eligible) };
        }),
        locationsWithoutHours: d.locs.filter((l) => !l.hours.length).length,
        unassigned: open,
        previousUnassigned: previousBreakdown.open,
        pendingRequests,
        overtimePeople: overtime.size,
        thresholdHours: OVERTIME_HOURS,
        totalShifts: inRange.length,
      }),
    };
  }

  async scheduling(
    orgId: string,
    userId: string,
    q: AnalyticsQuery,
  ): Promise<SchedulingResponse> {
    const d = await this.load(orgId, userId, q);
    const { range } = d.meta;
    const inRange = startingIn(d.shifts, d.byId, range);
    const b = breakdown(inRange);
    const locationRows: LocationRow[] = d.locs.map((l) => {
      const here = inRange.filter((s) => s.locationId === l.id);
      const c = coverageAt(l, d.shifts, range);
      return {
        id: l.id,
        name: l.name,
        scheduledHours: hours(
          scheduledMinutes(
            d.shifts.filter((s) => s.locationId === l.id),
            d.byId,
            range,
          ),
        ),
        shifts: here.length,
        unassigned: breakdown(here).open,
        coverage: l.hours.length ? rate(c.covered, c.eligible) : null,
        uncoveredHours: l.hours.length ? hours(c.eligible - c.covered) : null,
      };
    });
    return {
      ...d.meta,
      counts: {
        total: b.total,
        published: b.assigned + b.open,
        draft: b.draft,
        open: b.open,
        cancelled: b.cancelled,
      },
      locationRows,
      hoursByPosition: this.hoursByPosition(d),
      heatmap: heatCells(this.coverage(d, range)),
      conflicts: await this.conflicts(orgId, d, q.positionId),
    };
  }

  /**
   * Assigned, not cancelled shifts in the next 14 days outside the person's
   * availability (a day off, or outside weekly hours once they've set them):
   * the same check the schedule shows (availability-check.ts).
   */
  private async conflicts(
    orgId: string,
    d: Loaded,
    positionId?: string,
  ): Promise<SchedulingResponse['conflicts']> {
    const from = d.now;
    const to = new Date(from.getTime() + CONFLICT_DAYS * 86_400_000);
    const shifts = await this.prisma.shift.findMany({
      where: {
        orgId,
        locationId: { in: d.locs.map((l) => l.id) },
        status: { not: 'cancelled' },
        userId: { not: null },
        startsAt: { gte: from, lt: to },
        ...this.positionWhere(positionId),
      },
      select: {
        id: true,
        locationId: true,
        userId: true,
        startsAt: true,
        endsAt: true,
        user: { select: { firstName: true, lastName: true } },
      },
      orderBy: { startsAt: 'asc' },
    });
    const userIds = [...new Set(shifts.map((s) => s.userId!))];
    const firstDay = dateKeyIn(from, 'UTC');
    const [users, windows, daysOff] = await Promise.all([
      this.prisma.user.findMany({
        where: { id: { in: userIds } },
        select: { id: true, availabilitySetAt: true },
      }),
      this.prisma.availabilityWindow.findMany({
        where: { userId: { in: userIds } },
        select: {
          userId: true,
          weekday: true,
          startMinute: true,
          endMinute: true,
        },
      }),
      this.prisma.unavailableDate.findMany({
        where: {
          userId: { in: userIds },
          date: {
            gte: addDays(firstDay, -1),
            lte: addDays(firstDay, CONFLICT_DAYS + 1),
          },
        },
        select: { userId: true, date: true },
      }),
    ]);
    const isSet = new Map(users.map((u) => [u.id, !!u.availabilitySetAt]));
    const items: ConflictRow[] = [];
    for (const s of shifts) {
      const loc = d.byId.get(s.locationId)!;
      const snapshot = {
        isSet: isSet.get(s.userId!) ?? false,
        windows: windows.filter((w) => w.userId === s.userId),
        dates: daysOff.filter((x) => x.userId === s.userId).map((x) => x.date),
      };
      if (!conflictsWithAvailability(snapshot, s.startsAt, s.endsAt, loc.tz)) {
        continue;
      }
      items.push({
        shiftId: s.id,
        locationId: loc.id,
        location: loc.name,
        person: s.user ? personName(s.user) : 'Unnamed',
        ...describeShiftTime(s.startsAt, s.endsAt, loc.tz),
      });
    }
    return {
      items: items.slice(0, MAX_ROWS),
      total: items.length,
      from: firstDay,
      to: dateKeyIn(to, 'UTC'),
    };
  }

  async team(
    orgId: string,
    userId: string,
    q: AnalyticsQuery,
  ): Promise<TeamResponse> {
    const d = await this.load(orgId, userId, q);
    const { range } = d.meta;
    const locIds = d.locs.map((l) => l.id);
    const inRange = startingIn(d.shifts, d.byId, range).filter(isScheduled);
    const minutes = scheduledMinutesBy(
      d.shifts,
      d.byId,
      range,
      (s) => s.userId,
    );
    const overtime = this.overtimePeople(d);

    const memberships = await this.prisma.locationMember.findMany({
      where: { locationId: { in: locIds } },
      select: { userId: true, locationId: true },
    });
    const scheduledIds = [...minutes.keys()].filter(
      (id): id is string => id !== null,
    );
    const ids = [
      ...new Set([...memberships.map((m) => m.userId), ...scheduledIds]),
    ];
    const [allUsers, positions] = await Promise.all([
      this.prisma.user.findMany({
        where: { id: { in: ids } },
        select: { id: true, firstName: true, lastName: true, deletedAt: true },
      }),
      this.prisma.memberPosition.findMany({
        where: { userId: { in: ids }, position: { orgId } },
        select: { userId: true, position: { select: { name: true } } },
      }),
    ]);
    // Current members (deleted accounts aren't), plus anyone scheduled in the range.
    const memberIds = new Set(memberships.map((m) => m.userId));
    const activeMembers = new Set(
      allUsers
        .filter((u) => memberIds.has(u.id) && !u.deletedAt)
        .map((u) => u.id),
    );
    const users = allUsers.filter(
      (u) => activeMembers.has(u.id) || minutes.has(u.id),
    );
    const locName = new Map(d.locs.map((l) => [l.id, l.name]));
    const weeks = daysIn(range) / 7;
    const people: PersonRow[] = users
      .map((u) => {
        const mine = inRange.filter((s) => s.userId === u.id);
        return {
          id: u.id,
          name: personName(u),
          positions: positions
            .filter((p) => p.userId === u.id)
            .map((p) => p.position.name)
            .sort(),
          locations: memberships
            .filter((m) => m.userId === u.id)
            .map((m) => locName.get(m.locationId)!)
            .sort(),
          shifts: mine.length,
          hours: hours(minutes.get(u.id) ?? 0),
          noShows: mine.filter(
            (s) => s.noShowAt && s.startsAt.getTime() <= d.now.getTime(),
          ).length,
          overtimeWeeks: overtime.get(u.id) ?? 0,
          deleted: !!u.deletedAt,
        };
      })
      .sort((a, b) => b.hours - a.hours || a.name.localeCompare(b.name));
    const scheduledPeople = people.filter((p) => p.hours > 0);
    const totalHours = scheduledPeople.reduce((a, p) => a + p.hours, 0);
    const bands = [
      { label: 'Under 10 h', max: 10 },
      { label: '10–20 h', max: 20 },
      { label: '20–30 h', max: 30 },
      { label: '30–40 h', max: 40 },
      { label: 'Over 40 h', max: Infinity },
    ];
    return {
      ...d.meta,
      thresholdHours: OVERTIME_HOURS,
      kpis: {
        members: activeMembers.size,
        scheduledPeople: scheduledPeople.length,
        avgHours: scheduledPeople.length
          ? round1(totalHours / scheduledPeople.length)
          : null,
        overtimePeople: overtime.size,
      },
      people,
      distribution: bands.map((band, i) => ({
        label: band.label,
        count: scheduledPeople.filter((p) => {
          const perWeek = p.hours / weeks;
          const min = i === 0 ? -Infinity : bands[i - 1].max;
          return perWeek > min && perWeek <= band.max;
        }).length,
      })),
      hoursByPosition: this.hoursByPosition(d),
    };
  }

  async requests(
    orgId: string,
    userId: string,
    q: AnalyticsQuery,
  ): Promise<RequestsResponse> {
    const locs = await this.scope(orgId, userId, q.locationId);
    if (q.positionId && q.positionId !== 'none') {
      const p = await this.prisma.position.findFirst({
        where: { id: q.positionId, orgId },
        select: { id: true },
      });
      if (!p) throw new NotFoundException('Position not found');
    }
    const { lo, hi } = utcBounds(q.range);
    const rows = await this.prisma.shiftRequest.findMany({
      where: {
        orgId,
        locationId: { in: locs.map((l) => l.id) },
        createdAt: { gte: lo, lt: hi },
        ...(q.positionId ? { shift: this.positionWhere(q.positionId) } : {}),
      },
      select: {
        type: true,
        status: true,
        createdAt: true,
        decidedAt: true,
        locationId: true,
      },
    });
    const byId = new Map(locs.map((l) => [l.id, l]));
    const granularity = granularityFor(q.range);
    const buckets = bucketsOf(q.range, granularity);
    const volume = buckets.map((b) => ({ ...b, ...zeroTypes() }));
    const cohort = rows.filter((r) => {
      const loc = byId.get(r.locationId)!;
      const [start, end] = windowIn(q.range, loc.tz);
      const t = r.createdAt.getTime();
      if (t < start || t >= end) return false;
      const day = dateKeyIn(r.createdAt, loc.tz);
      const bucket = volume.find((b) => b.from <= day && day <= b.to);
      if (bucket && isType(r.type)) bucket[r.type]++;
      return true;
    });
    return {
      range: q.range,
      previous: previousRange(q.range),
      granularity,
      locations: locs.map((l) => ({
        id: l.id,
        name: l.name,
        hasHours: l.hours.length > 0,
      })),
      positionId: q.positionId ?? null,
      volume,
      ...requestStats(cohort),
    };
  }
}
