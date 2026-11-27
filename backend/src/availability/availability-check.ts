import { addDays, dateKeyIn, minutesIn, weekdayOf } from '../common/zoned-time';
import { MINUTES_PER_DAY } from './limits';

export interface AvailabilitySnapshot {
  isSet: boolean;
  windows: { weekday: number; startMinute: number; endMinute: number }[];
  /** "YYYY-MM-DD" days off. */
  dates: string[];
}

/**
 * True when a shift falls outside someone's availability, in the location's
 * timezone. Same rules as the web app's features/availability/utils/check.ts:
 * a day off always conflicts; weekly hours only once they've been set; an
 * overnight shift must fit the end of one day and the start of the next.
 */
export function conflictsWithAvailability(
  a: AvailabilitySnapshot,
  startsAt: Date,
  endsAt: Date,
  tz: string,
): boolean {
  const startDay = dateKeyIn(startsAt, tz);
  const endDay = dateKeyIn(endsAt, tz);
  const startMin = minutesIn(startsAt, tz);
  const endMin = minutesIn(endsAt, tz);
  const lastDay =
    endMin === 0 && endDay !== startDay ? addDays(endDay, -1) : endDay;

  const parts =
    startDay === lastDay
      ? [
          {
            day: startDay,
            from: startMin,
            to: endDay === startDay ? endMin : MINUTES_PER_DAY,
          },
        ]
      : [
          { day: startDay, from: startMin, to: MINUTES_PER_DAY },
          { day: lastDay, from: 0, to: endMin },
        ];

  return parts.some((p) => {
    if (a.dates.includes(p.day)) return true;
    if (!a.isSet) return false;
    return !a.windows.some(
      (w) =>
        w.weekday === weekdayOf(p.day) &&
        w.startMinute <= p.from &&
        p.to <= w.endMinute,
    );
  });
}
