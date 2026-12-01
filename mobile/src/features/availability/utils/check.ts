// Copied from web/src/features/availability/utils/check.ts — keep the two in step.
import { addDays, dateKeyIn, dayLabel, timeIn, type DateKey } from "@/features/schedule/utils/time";
import type { Availability, AvailabilityWindow, UnavailableDate } from "../hooks/useAvailability";
import { MINUTES_PER_DAY, WEEKDAY_NAMES, formatWindows, timeToMinutes } from "@/lib/weekly-hours/minutes";

/** 0 = Monday … 6 = Sunday, for a calendar day. */
export function weekdayOf(day: DateKey): number {
  return (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7;
}

/** What someone's availability says about one calendar day. */
export type DayAvailability =
  | { kind: "any" }
  | { kind: "off"; date?: UnavailableDate }
  | { kind: "hours"; windows: AvailabilityWindow[] };

export function dayAvailability(a: Availability | undefined, day: DateKey): DayAvailability {
  if (!a) return { kind: "any" };
  const date = a.unavailableDates.find((d) => d.date === day);
  if (date) return { kind: "off", date };
  if (!a.isSet) return { kind: "any" };
  const windows = a.windows.filter((w) => w.weekday === weekdayOf(day));
  return windows.length ? { kind: "hours", windows } : { kind: "off" };
}

const covers = (windows: AvailabilityWindow[], from: number, to: number) =>
  windows.some((w) => w.startMinute <= from && to <= w.endMinute);

/**
 * Whether a shift fits someone's availability, in the location's timezone.
 * null = fits (or they haven't set any); otherwise why not, for a warning.
 * An overnight shift has to fit the end of one day and the start of the next.
 */
export function availabilityProblem(a: Availability | undefined, startsAt: string, endsAt: string, tz: string): string | null {
  if (!a) return null;
  const startDay = dateKeyIn(startsAt, tz);
  const endDay = dateKeyIn(endsAt, tz);
  const startMin = timeToMinutes(timeIn(startsAt, tz));
  const endMin = timeToMinutes(timeIn(endsAt, tz));

  // A shift ending exactly at midnight doesn't touch the next day.
  const lastDay = endMin === 0 && endDay !== startDay ? addDays(endDay, -1) : endDay;
  const parts: { day: DateKey; from: number; to: number }[] =
    startDay === lastDay
      ? [{ day: startDay, from: startMin, to: endDay === startDay ? endMin : MINUTES_PER_DAY }]
      : [
          { day: startDay, from: startMin, to: MINUTES_PER_DAY },
          { day: lastDay, from: 0, to: endMin },
        ];

  for (const p of parts) {
    const d = dayAvailability(a, p.day);
    if (d.kind === "any") continue;
    if (d.kind === "off") {
      return d.date
        ? `Unavailable on ${dayLabel(p.day)}${d.date.note ? ` (${d.date.note})` : ""}`
        : `Not available on ${WEEKDAY_NAMES[weekdayOf(p.day)]}s`;
    }
    if (!covers(d.windows, p.from, p.to)) {
      return `Available ${formatWindows(d.windows)} on ${WEEKDAY_NAMES[weekdayOf(p.day)]}s`;
    }
  }
  return null;
}
