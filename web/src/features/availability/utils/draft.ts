import type { AvailabilityWindow } from "../hooks/useAvailability";
import { MINUTES_PER_DAY, minutesToTime, timeToMinutes } from "./minutes";

/** A time range being edited. "00:00" as an end means midnight (end of day). */
export interface DraftRange {
  start: string;
  end: string;
}

/** Seven days, Monday first. An empty day = not available. */
export type DraftWeek = DraftRange[][];

/** Before anyone has set availability, suggest Mon–Fri 9–5. */
export const DEFAULT_WEEK: DraftWeek = Array.from({ length: 7 }, (_, i) => (i < 5 ? [{ start: "09:00", end: "17:00" }] : []));

const endMinutes = (end: string) => (end === "00:00" ? MINUTES_PER_DAY : timeToMinutes(end));

export function toDraft(windows: AvailabilityWindow[]): DraftWeek {
  return Array.from({ length: 7 }, (_, day) =>
    windows
      .filter((w) => w.weekday === day)
      .sort((a, b) => a.startMinute - b.startMinute)
      .map((w) => ({ start: minutesToTime(w.startMinute), end: minutesToTime(w.endMinute) }))
  );
}

export function toWindows(week: DraftWeek): AvailabilityWindow[] {
  return week.flatMap((ranges, weekday) =>
    ranges.map((r) => ({ weekday, startMinute: timeToMinutes(r.start), endMinute: endMinutes(r.end) }))
  );
}

/** A problem with one day's ranges, or null. Mirrors the backend's checks. */
export function dayError(ranges: DraftRange[]): string | null {
  const parsed = ranges.map((r) => ({ s: timeToMinutes(r.start), e: endMinutes(r.end) })).sort((a, b) => a.s - b.s);
  if (parsed.some((r) => r.e <= r.s)) return "End time must be after the start";
  for (let i = 1; i < parsed.length; i++) if (parsed[i].s < parsed[i - 1].e) return "Time ranges can't overlap";
  return null;
}
