import { useAuth } from "@/context/AuthContext";
import type { OrgLocation } from "@/context/OrgContext";
import { OPEN_REQUEST_STATUSES, useShiftRequests } from "@/features/requests/hooks/useShiftRequests";
import { useShifts, type Shift } from "@/features/schedule/hooks/useShifts";
import { useNow } from "@/features/schedule/hooks/useNow";
import { addDays, dateKeyIn, hoursBetween, locationTimeZone, startOfWeek, weekRange } from "@/features/schedule/utils/time";

const LOOKAHEAD_DAYS = 14;

/**
 * The signed-in person's shifts for Home, from data the app already loads:
 * one query for their own published shifts from this week's Monday to two
 * weeks ahead, and their open requests. Days are each shift's location's
 * days; the week is Monday to Sunday in `tz`.
 */
export function useMyWeek(orgId: string, locations: OrgLocation[], tz: string) {
  const now = useNow();
  const { profile } = useAuth();
  const today = dateKeyIn(now, tz);
  const monday = startOfWeek(today);
  // Whole hours keep the query key stable between minute ticks.
  const hour = new Date(now);
  hour.setMinutes(0, 0, 0);
  const range = { from: weekRange(monday, tz).from, to: new Date(hour.getTime() + LOOKAHEAD_DAYS * 86_400_000).toISOString() };
  const { data: shifts = [], isLoading, error, refetch } = useShifts(orgId, range, null, 60_000);
  const { data: requests = [] } = useShiftRequests(orgId);

  const tzOf = (s: Shift) => locationTimeZone(locations.find((l) => l.id === s.locationId));
  const dayOf = (s: Shift) => dateKeyIn(s.startsAt, tzOf(s));
  const todayOf = (s: Shift) => dateKeyIn(now, tzOf(s));

  const todays = shifts.filter((s) => dayOf(s) === todayOf(s));
  const upcoming = shifts.filter((s) => dayOf(s) > todayOf(s) && new Date(s.endsAt) > now);
  const sunday = addDays(monday, 6);
  const thisWeek = shifts.filter((s) => s.status !== "cancelled" && dayOf(s) >= monday && dayOf(s) <= sunday);

  return {
    now,
    isLoading,
    error,
    refetch,
    todays,
    upcoming,
    tzOf,
    week: {
      shifts: thisWeek.length,
      hours: thisWeek.reduce((sum, s) => sum + hoursBetween(s.startsAt, s.endsAt), 0),
      pendingRequests: requests.filter((r) => r.requester.id === profile?.id && OPEN_REQUEST_STATUSES.includes(r.status)).length,
    },
  };
}
