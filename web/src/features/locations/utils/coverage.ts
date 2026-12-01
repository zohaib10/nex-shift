import type { OrgLocation } from "@/context/OrgContext";
import type { Shift } from "@/features/schedule/hooks/useShifts";
import { addDays, dateKeyIn, locationTimeZone, startOfWeek, zonedToUtc } from "@/features/schedule/utils/time";
import { MINUTES_PER_DAY, minutesToTime } from "@/lib/weekly-hours/minutes";

/** Shorter gaps (a few minutes between back-to-back shifts) aren't worth flagging. */
const MIN_GAP_MS = 15 * 60_000;

type Interval = [start: number, end: number];

export interface CoverageGap {
  locationId: string;
  start: Date;
  end: Date;
}

export interface Coverage {
  /** Open time from now to the end of each location's week with nobody on a published shift. */
  gaps: CoverageGap[];
  /** Their total length, in hours. */
  hours: number;
  /** Locations measured (they have opening hours). */
  withHours: number;
  /** Locations that can't be measured yet. */
  withoutHours: number;
}

/** Sorted, with overlapping or touching intervals joined. */
function merge(intervals: Interval[]): Interval[] {
  const out: Interval[] = [];
  for (const [s, e] of [...intervals].sort((a, b) => a[0] - b[0])) {
    const last = out[out.length - 1];
    if (last && s <= last[1]) last[1] = Math.max(last[1], e);
    else out.push([s, e]);
  }
  return out;
}

/** `open` minus `covered`; both merged. */
function subtract(open: Interval[], covered: Interval[]): Interval[] {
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

/** When `loc` is open from `now` to the end of its week (Mon–Sun, its timezone), as UTC ms. */
function openIntervals(loc: OrgLocation, now: Date): Interval[] {
  const tz = locationTimeZone(loc);
  const monday = startOfWeek(dateKeyIn(now, tz));
  const at = (day: string, minute: number) =>
    minute === MINUTES_PER_DAY
      ? zonedToUtc(addDays(day, 1), "00:00", tz).getTime()
      : zonedToUtc(day, minutesToTime(minute), tz).getTime();

  const intervals: Interval[] = [];
  for (let weekday = 0; weekday < 7; weekday++) {
    const day = addDays(monday, weekday);
    for (const w of loc.hours ?? []) {
      if (w.weekday !== weekday) continue;
      const start = Math.max(at(day, w.startMinute), now.getTime());
      const end = at(day, w.endMinute);
      if (end > start) intervals.push([start, end]);
    }
  }
  // Joined so a 24/7 location's days run into each other.
  return merge(intervals);
}

/**
 * Coverage gaps for the rest of this week. Only published shifts with someone
 * assigned count as cover: drafts, open shifts, cancellations and no-shows don't.
 */
export function coverageGaps(locations: OrgLocation[], shifts: Shift[], now: Date): Coverage {
  const gaps: CoverageGap[] = [];
  let withHours = 0;
  let withoutHours = 0;

  for (const loc of locations) {
    if (!loc.hours?.length) {
      withoutHours++;
      continue;
    }
    withHours++;
    const covered = merge(
      shifts
        .filter((s) => s.locationId === loc.id && s.status === "published" && s.userId && !s.noShowAt)
        .map((s): Interval => [new Date(s.startsAt).getTime(), new Date(s.endsAt).getTime()])
    );
    for (const [s, e] of subtract(openIntervals(loc, now), covered)) {
      if (e - s >= MIN_GAP_MS) gaps.push({ locationId: loc.id, start: new Date(s), end: new Date(e) });
    }
  }

  gaps.sort((a, b) => a.start.getTime() - b.start.getTime());
  const hours = gaps.reduce((sum, g) => sum + (g.end.getTime() - g.start.getTime()), 0) / 3.6e6;
  return { gaps, hours, withHours, withoutHours };
}
