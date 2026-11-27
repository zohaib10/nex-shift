"use client";

import * as React from "react";
import { History, Loader2 } from "lucide-react";
import type { OrgLocation } from "@/context/OrgContext";
import { apiErrorMessage } from "@/features/team/hooks/useTeam";
import { useMonthHistory } from "../hooks/useMonthHistory";
import { useNow } from "../hooks/useNow";
import {
  addMonths,
  browserTimeZone,
  dateKeyIn,
  dayLabel,
  locationTimeZone,
  monthLabel,
  startOfMonth,
  type DateKey,
} from "../utils/time";
import { PeriodNav } from "./PeriodNav";
import { HistorySummary } from "./HistorySummary";
import { ShiftListItem } from "./ShiftListItem";

/** A staff member's finished shifts, a month at a time, newest first, with totals. */
export function ShiftHistory({
  orgId,
  locations,
  locationId,
}: {
  orgId: string;
  locations: OrgLocation[];
  /** null = every location they work at. */
  locationId: string | null;
}) {
  const selected = locations.find((l) => l.id === locationId);
  const tz = selected ? locationTimeZone(selected) : browserTimeZone();
  const now = useNow();
  const thisMonth = startOfMonth(dateKeyIn(now, tz));
  const [month, setMonth] = React.useState<DateKey>(thisMonth);

  const { past, totals, isLoading, error } = useMonthHistory(orgId, locationId, month, tz, now);

  const tzOf = (id: string) => locationTimeZone(locations.find((l) => l.id === id));
  return (
    <>
      <div className="mb-[14px]">
        <PeriodNav
          unit="month"
          label={monthLabel(month)}
          todayLabel="This month"
          onPrev={() => setMonth(addMonths(month, -1))}
          onNext={() => setMonth(addMonths(month, 1))}
          onToday={() => setMonth(thisMonth)}
        />
      </div>

      {error && <p className="text-[0.8rem] text-red-500 mb-[10px]">{apiErrorMessage(error, "Couldn't load your history.")}</p>}
      {isLoading ? (
        <div className="flex justify-center py-[48px]"><Loader2 className="w-[18px] h-[18px] animate-spin text-acc" /></div>
      ) : (
        <>
          <HistorySummary totals={totals} caption={monthLabel(month)} />
          {past.length === 0 ? (
            <div className="flex flex-col items-center py-[40px] text-center">
              <History className="w-[18px] h-[18px] text-tx3 mb-[10px]" strokeWidth={2} />
              <div className="text-[0.84rem] font-[600] text-tx">No shifts in {monthLabel(month)}</div>
            </div>
          ) : (
            <div className="bg-surf border border-brd rounded-[14px] overflow-hidden max-w-[720px]">
              {past.map((s) => (
                <ShiftListItem
                  key={s.id}
                  shift={s}
                  tz={tzOf(s.locationId)}
                  now={now}
                  subtitle={[
                    dayLabel(dateKeyIn(s.startsAt, tzOf(s.locationId))),
                    locations.length > 1 ? locations.find((l) => l.id === s.locationId)?.name : "",
                  ].filter(Boolean).join(" · ")}
                />
              ))}
            </div>
          )}
        </>
      )}
    </>
  );
}
