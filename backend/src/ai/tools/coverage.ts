import { addDays, weekdayOf, zonedToUtc } from '../../common/zoned-time';

/**
 * Coverage gaps: time a location is open with nobody on a published shift.
 * The same rules as the web's features/locations/utils/coverage.ts (which
 * covers the rest of this week); this takes any range of local days. Only
 * published shifts with someone assigned and no no-show count as cover:
 * drafts, open shifts and cancellations don't.
 */

/** Shorter gaps (a few minutes between back-to-back shifts) aren't worth flagging. */
export const MIN_GAP_MS = 15 * 60_000;

type Interval = [start: number, end: number];

/** Sorted, with overlapping or touching intervals joined. */
export function merge(intervals: Interval[]): Interval[] {
  const out: Interval[] = [];
  for (const [s, e] of [...intervals].sort((a, b) => a[0] - b[0])) {
    const last = out[out.length - 1];
    if (last && s <= last[1]) last[1] = Math.max(last[1], e);
    else out.push([s, e]);
  }
  return out;
}

/** `open` minus `covered`; both merged. */
export function subtract(open: Interval[], covered: Interval[]): Interval[] {
  const out: Interval[] = [];
  for (const [s, e] of open) {
    let cursor = s;
    for (const [cs, ce] of covered) {
      if (ce <= cursor || cs >= e) continue;
      if (cs > cursor) out.push([cursor, cs]);
      cursor = Math.max(cursor, ce);
      if (cursor >= e) break;
    }
    if (cursor < e) out.push([cursor, e]);
  }
  return out;
}

export interface CoverageShift {
  startsAt: Date;
  endsAt: Date;
  status: string;
  userId: string | null;
  noShowAt: Date | null;
}

/**
 * Gaps at one location over local days [from, to], not before `notBefore`
 * (pass now to skip the past). Empty when it has no opening hours.
 */
export function coverageGaps(
  hours: { weekday: number; startMinute: number; endMinute: number }[],
  shifts: CoverageShift[],
  range: { from: string; to: string; tz: string; notBefore?: Date },
): { start: Date; end: Date }[] {
  const floor = range.notBefore?.getTime() ?? -Infinity;
  const open: Interval[] = [];
  for (let day = range.from; day <= range.to; day = addDays(day, 1)) {
    const weekday = weekdayOf(day);
    for (const w of hours) {
      if (w.weekday !== weekday) continue;
      const start = Math.max(
        zonedToUtc(day, w.startMinute, range.tz).getTime(),
        floor,
      );
      const end = zonedToUtc(day, w.endMinute, range.tz).getTime();
      if (end > start) open.push([start, end]);
    }
  }
  const covered = merge(
    shifts
      .filter((s) => s.status === 'published' && s.userId && !s.noShowAt)
      .map((s): Interval => [s.startsAt.getTime(), s.endsAt.getTime()]),
  );
  // Joined first so a 24/7 location's days run into each other.
  return subtract(merge(open), covered)
    .filter(([s, e]) => e - s >= MIN_GAP_MS)
    .map(([s, e]) => ({ start: new Date(s), end: new Date(e) }));
}
