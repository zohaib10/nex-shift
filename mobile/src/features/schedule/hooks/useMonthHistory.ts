// Copied from web/src/features/schedule/hooks/useMonthHistory.ts — keep the two in step.
import type { Shift } from "./useShifts";
import { useShifts } from "./useShifts";
import { shiftState, type ShiftState } from "../utils/state";
import { addMonths, hoursBetween, zonedToUtc, type DateKey } from "../utils/time";

export interface MonthTotals {
  hours: number;
  completed: number;
  noShows: number;
  cancelled: number;
}

/**
 * A staff member's finished shifts in one month (newest first) and their
 * totals. "Finished" = started in the month and already ended; anything not
 * over yet belongs to Upcoming. `month` is its first day, in `tz`.
 */
export function useMonthHistory(orgId: string, locationId: string | null, month: DateKey, tz: string, now: Date) {
  const range = {
    from: zonedToUtc(month, "00:00", tz).toISOString(),
    to: zonedToUtc(addMonths(month, 1), "00:00", tz).toISOString(),
  };
  const query = useShifts(orgId, range, locationId);

  // The query returns overlaps, so an overnight shift from last month is dropped here.
  const past: Shift[] = (query.data ?? [])
    .filter((s) => s.startsAt >= range.from && new Date(s.endsAt) <= now)
    .sort((a, b) => b.startsAt.localeCompare(a.startsAt));
  const states: ShiftState[] = past.map((s) => shiftState(s, now));
  const done = past.filter((_, i) => states[i] === "completed");

  const totals: MonthTotals = {
    hours: done.reduce((sum, s) => sum + hoursBetween(s.startsAt, s.endsAt), 0),
    completed: done.length,
    noShows: states.filter((s) => s === "no_show").length,
    cancelled: states.filter((s) => s === "cancelled").length,
  };

  return { past, totals, isLoading: query.isLoading, error: query.error };
}
