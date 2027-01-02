import {
  addDays,
  dateKeyIn,
  minutesIn,
  startOfWeek,
  weekdayOf,
  zonedToUtc,
} from '../common/zoned-time';
import { merge } from '../ai/tools/coverage';
import type {
  DayRange,
  Granularity,
  HeatCell,
  ShiftBreakdown,
} from './analytics.types';

/**
 * The analytics rules, as plain functions (no Prisma), so they can be tested
 * on their own. Every time range is half-open, [start, end): a shift ending
 * at midnight doesn't touch the next day. Days are local to each location.
 *
 * - Scheduled: published, someone assigned (cancelled and drafts excluded;
 *   a no-show was still scheduled). Hours count only the part inside the range.
 * - Cover: scheduled and not a recorded no-show.
 * - Counts (breakdown, open shifts, no-shows) go by the local day a shift starts.
 */

export interface CalcShift {
  id: string;
  locationId: string;
  userId: string | null;
  positionId: string | null;
  startsAt: Date;
  endsAt: Date;
  status: string;
  noShowAt: Date | null;
}

export interface CalcLocation {
  id: string;
  name: string;
  /** IANA; UTC when the location has none. */
  tz: string;
  hours: { weekday: number; startMinute: number; endMinute: number }[];
}

type Interval = [start: number, end: number];

const MINUTE = 60_000;
const DAY_MS = 86_400_000;
const DST_STEP = 15 * MINUTE;

/** Local minutes since midnight at `t`, on local day `day` (the repeated hour reads as itself). */
function localMinuteOfDay(
  t: number,
  dayStart: number,
  day: string,
  tz: string,
) {
  const d = new Date(t);
  // minutesIn wraps at midnight; anything on this day before dayStart can't happen.
  return dateKeyIn(d, tz) === day
    ? minutesIn(d, tz)
    : 1440 + (t - dayStart) / MINUTE;
}

export const isScheduled = (s: CalcShift) =>
  s.status === 'published' && s.userId !== null;
export const countsAsCover = (s: CalcShift) => isScheduled(s) && !s.noShowAt;

export function daysIn(r: DayRange): number {
  return (
    Math.round(
      (Date.parse(`${r.to}T00:00:00Z`) - Date.parse(`${r.from}T00:00:00Z`)) /
        DAY_MS,
    ) + 1
  );
}

/** The period of the same length just before `r`. */
export function previousRange(r: DayRange): DayRange {
  const n = daysIn(r);
  return { from: addDays(r.from, -n), to: addDays(r.from, -1) };
}

/** [start, end) of local days [from, to] in `tz`, in ms. */
export function windowIn(r: DayRange, tz: string): Interval {
  return [
    zonedToUtc(r.from, 0, tz).getTime(),
    zonedToUtc(addDays(r.to, 1), 0, tz).getTime(),
  ];
}

export function overlapMs(a: Interval, b: Interval): number {
  return Math.max(0, Math.min(a[1], b[1]) - Math.max(a[0], b[0]));
}

const shiftInterval = (s: CalcShift): Interval => [
  s.startsAt.getTime(),
  s.endsAt.getTime(),
];

export const startsWithin = (s: CalcShift, w: Interval) =>
  s.startsAt.getTime() >= w[0] && s.startsAt.getTime() < w[1];

/** Daily up to a month, weekly beyond; the last bucket may be shorter. */
export function granularityFor(r: DayRange): Granularity {
  return daysIn(r) <= 31 ? 'day' : 'week';
}

export function bucketsOf(r: DayRange, g: Granularity): DayRange[] {
  const step = g === 'day' ? 1 : 7;
  const out: DayRange[] = [];
  for (let d = r.from; d <= r.to; d = addDays(d, step)) {
    const end = addDays(d, step - 1);
    out.push({ from: d, to: end < r.to ? end : r.to });
  }
  return out;
}

/** Scheduled minutes of `shifts` inside each location's local `r`. */
export function scheduledMinutes(
  shifts: CalcShift[],
  locs: Map<string, CalcLocation>,
  r: DayRange,
): number {
  const windows = new Map<string, Interval>();
  let total = 0;
  for (const s of shifts) {
    if (!isScheduled(s)) continue;
    const loc = locs.get(s.locationId);
    if (!loc) continue;
    let w = windows.get(loc.id);
    if (!w) windows.set(loc.id, (w = windowIn(r, loc.tz)));
    total += overlapMs(shiftInterval(s), w);
  }
  return total / MINUTE;
}

/** Scheduled minutes per bucket. */
export function scheduledByBucket(
  shifts: CalcShift[],
  locs: Map<string, CalcLocation>,
  buckets: DayRange[],
): number[] {
  return buckets.map((b) => scheduledMinutes(shifts, locs, b));
}

/** Scheduled minutes of each shift in the range, keyed by `key(shift)`. */
export function scheduledMinutesBy<K>(
  shifts: CalcShift[],
  locs: Map<string, CalcLocation>,
  r: DayRange,
  key: (s: CalcShift) => K,
): Map<K, number> {
  const out = new Map<K, number>();
  for (const s of shifts) {
    const m = scheduledMinutes([s], locs, r);
    if (m > 0) out.set(key(s), (out.get(key(s)) ?? 0) + m);
  }
  return out;
}

/** Shifts starting on a local day in `r` at their location. */
export function startingIn(
  shifts: CalcShift[],
  locs: Map<string, CalcLocation>,
  r: DayRange,
): CalcShift[] {
  const windows = new Map<string, Interval>();
  return shifts.filter((s) => {
    const loc = locs.get(s.locationId);
    if (!loc) return false;
    let w = windows.get(loc.id);
    if (!w) windows.set(loc.id, (w = windowIn(r, loc.tz)));
    return startsWithin(s, w);
  });
}

/**
 * Each shift in exactly one group: cancelled, else draft, else open
 * (published, nobody assigned), else assigned. No-shows stay assigned.
 */
export function breakdown(shifts: CalcShift[]): ShiftBreakdown {
  const b = { assigned: 0, draft: 0, open: 0, cancelled: 0, total: 0 };
  for (const s of shifts) {
    if (s.status === 'cancelled') b.cancelled++;
    else if (s.status !== 'published') b.draft++;
    else if (!s.userId) b.open++;
    else b.assigned++;
    b.total++;
  }
  return b;
}

/** Recorded no-shows among scheduled shifts that have started by `now`. */
export function noShows(shifts: CalcShift[], now: Date) {
  const eligible = shifts.filter(
    (s) => isScheduled(s) && s.startsAt.getTime() <= now.getTime(),
  );
  return {
    eligible: eligible.length,
    noShows: eligible.filter((s) => s.noShowAt).length,
  };
}

/** Length of `[t0, t1)` covered by the sorted, merged `covered`. */
function coveredWithin(covered: Interval[], t0: number, t1: number): number {
  // First interval ending after t0.
  let lo = 0;
  let hi = covered.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (covered[mid][1] <= t0) lo = mid + 1;
    else hi = mid;
  }
  let sum = 0;
  for (let i = lo; i < covered.length && covered[i][0] < t1; i++) {
    sum += overlapMs(covered[i], [t0, t1]);
  }
  return sum;
}

export interface Coverage {
  /** Opening minutes in the range. */
  eligible: number;
  /** Of those, minutes with at least one person on a scheduled shift (no-shows excluded). */
  covered: number;
  /** [weekday * 24 + hour] → minutes, in the location's local time. */
  cellEligible: number[];
  cellCovered: number[];
}

export const emptyCoverage = (): Coverage => ({
  eligible: 0,
  covered: 0,
  cellEligible: new Array<number>(168).fill(0),
  cellCovered: new Array<number>(168).fill(0),
});

/**
 * Opening-hour coverage at one location over local days `r`, split into
 * local weekday × hour cells. Overlapping shifts are merged first, so two
 * people on at once count once. Uses the location's current opening hours
 * for every day (past hours aren't stored). DST days are measured in real
 * minutes: a skipped hour has none, a repeated one has two hours' worth.
 */
export function coverageAt(
  loc: CalcLocation,
  shifts: CalcShift[],
  r: DayRange,
  into: Coverage = emptyCoverage(),
): Coverage {
  if (!loc.hours.length) return into;
  const covered = merge(
    shifts
      .filter((s) => s.locationId === loc.id && countsAsCover(s))
      .map(shiftInterval),
  );
  for (let day = r.from; day <= r.to; day = addDays(day, 1)) {
    const weekday = weekdayOf(day);
    const windows = loc.hours.filter((w) => w.weekday === weekday);
    if (!windows.length) continue;
    const dayStart = zonedToUtc(day, 0, loc.tz).getTime();
    const dayEnd = zonedToUtc(addDays(day, 1), 0, loc.tz).getTime();
    const add = (localMinute: number, t0: number, t1: number) => {
      const e = (t1 - t0) / MINUTE;
      const c = coveredWithin(covered, t0, t1) / MINUTE;
      const cell = weekday * 24 + Math.min(Math.floor(localMinute / 60), 23);
      into.cellEligible[cell] += e;
      into.cellCovered[cell] += c;
      into.eligible += e;
      into.covered += c;
    };
    if (dayEnd - dayStart !== DAY_MS) {
      // A DST day: walk its real minutes in 15-minute steps (offsets move in
      // 15-minute multiples) and file each under the local hour it shows.
      for (let t = dayStart; t < dayEnd; t += DST_STEP) {
        const local = localMinuteOfDay(t, dayStart, day, loc.tz);
        if (
          windows.some((w) => local >= w.startMinute && local < w.endMinute)
        ) {
          add(local, t, t + DST_STEP);
        }
      }
      continue;
    }
    // A normal day maps local minutes straight across.
    for (const w of windows) {
      for (let h = Math.floor(w.startMinute / 60); h * 60 < w.endMinute; h++) {
        const a = Math.max(w.startMinute, h * 60);
        const b = Math.min(w.endMinute, h * 60 + 60);
        if (b > a) add(a, dayStart + a * MINUTE, dayStart + b * MINUTE);
      }
    }
  }
  return into;
}

export function heatCells(c: Coverage): HeatCell[] {
  const out: HeatCell[] = [];
  for (let i = 0; i < 168; i++) {
    if (c.cellEligible[i] <= 0) continue;
    out.push({
      weekday: Math.floor(i / 24),
      hour: i % 24,
      // Kept to 0.01 so a cell covered 99.9% doesn't round up to fully covered.
      eligibleMinutes: Math.round(c.cellEligible[i] * 100) / 100,
      coveredMinutes: Math.round(c.cellCovered[i] * 100) / 100,
    });
  }
  return out;
}

export const round1 = (n: number) => Math.round(n * 10) / 10;
export const hours = (minutes: number) => round1(minutes / 60);

/** Percent, or null with nothing to divide by. */
export function rate(part: number, whole: number): number | null {
  return whole > 0 ? round1((part / whole) * 100) : null;
}

/** Percent change, or null when there's nothing before to compare with. */
export function changePct(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return round1(((current - previous) / previous) * 100);
}

export function changePts(
  current: number | null,
  previous: number | null,
): number | null {
  return current === null || previous === null
    ? null
    : round1(current - previous);
}

/**
 * Scheduled minutes per person per week (Monday–Sunday), each shift counted
 * whole in the week of the local day it starts. Only weeks that touch `r`.
 */
export function weeklyMinutes(
  shifts: CalcShift[],
  locs: Map<string, CalcLocation>,
  r: DayRange,
): Map<string, Map<string, number>> {
  const first = startOfWeek(r.from);
  const last = startOfWeek(r.to);
  const out = new Map<string, Map<string, number>>();
  for (const s of shifts) {
    if (!isScheduled(s)) continue;
    const loc = locs.get(s.locationId);
    if (!loc) continue;
    const week = startOfWeek(dateKeyIn(s.startsAt, loc.tz));
    if (week < first || week > last) continue;
    const perWeek = out.get(s.userId!) ?? new Map<string, number>();
    const m = (s.endsAt.getTime() - s.startsAt.getTime()) / MINUTE;
    perWeek.set(week, (perWeek.get(week) ?? 0) + m);
    out.set(s.userId!, perWeek);
  }
  return out;
}

/** Weeks above `thresholdHours`, per person. */
export function overtimeWeeks(
  weekly: Map<string, Map<string, number>>,
  thresholdHours: number,
): Map<string, number> {
  const out = new Map<string, number>();
  for (const [userId, weeks] of weekly) {
    const n = [...weeks.values()].filter((m) => m > thresholdHours * 60).length;
    if (n) out.set(userId, n);
  }
  return out;
}

/** The first and last days the shift fetch must cover for `r`, its previous period and its weeks. */
export function fetchSpan(r: DayRange): DayRange {
  const prev = previousRange(r);
  const weekStart = startOfWeek(r.from);
  const weekEnd = addDays(startOfWeek(r.to), 6);
  return {
    from: prev.from < weekStart ? prev.from : weekStart,
    to: weekEnd > r.to ? weekEnd : r.to,
  };
}

/** A UTC window surely containing local days `r` in any timezone, widened by the longest shift. */
export function utcBounds(r: DayRange): { lo: Date; hi: Date } {
  const slack = 38 * 3_600_000; // 24 h shift + 14 h offset
  return {
    lo: new Date(Date.parse(`${r.from}T00:00:00Z`) - slack),
    hi: new Date(Date.parse(`${addDays(r.to, 1)}T00:00:00Z`) + slack),
  };
}
