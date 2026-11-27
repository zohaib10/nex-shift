"use client";

import type { OrgLocation } from "@/context/OrgContext";
import { useMonthHistory } from "../hooks/useMonthHistory";
import { useNow } from "../hooks/useNow";
import { browserTimeZone, dateKeyIn, locationTimeZone, monthLabel, startOfMonth } from "../utils/time";
import { HistorySummary } from "./HistorySummary";

/** This month's totals so far, shown above Upcoming. */
export function MonthToDateSummary({ orgId, locations, locationId }: { orgId: string; locations: OrgLocation[]; locationId: string | null }) {
  const selected = locations.find((l) => l.id === locationId);
  const tz = selected ? locationTimeZone(selected) : browserTimeZone();
  const now = useNow();
  const month = startOfMonth(dateKeyIn(now, tz));
  const { totals, isLoading } = useMonthHistory(orgId, locationId, month, tz, now);

  if (isLoading) return null;
  return <HistorySummary totals={totals} caption={`${monthLabel(month)} so far`} />;
}
