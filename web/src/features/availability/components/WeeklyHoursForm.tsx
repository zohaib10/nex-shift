"use client";

import * as React from "react";
import { Copy, Loader2 } from "lucide-react";
import { apiErrorMessage } from "@/features/team/hooks/useTeam";
import { useSetWeeklyAvailability, type Availability } from "../hooks/useAvailability";
import { DEFAULT_WEEK, dayError, toDraft, toWindows, type DraftWeek } from "@/lib/weekly-hours/draft";
import { WEEKDAY_NAMES } from "@/lib/weekly-hours/minutes";
import { WeekdayRow } from "@/components/weekly-hours/WeekdayRow";

/** Edit the weekly hours someone can work. Starts from what's saved (or Mon–Fri 9–5). */
export function WeeklyHoursForm({ availability }: { availability: Availability }) {
  const saved = availability.isSet ? toDraft(availability.windows) : DEFAULT_WEEK;
  const [week, setWeek] = React.useState<DraftWeek>(saved);
  const save = useSetWeeklyAvailability();

  const errors = week.map(dayError);
  const dirty = !availability.isSet || JSON.stringify(week) !== JSON.stringify(saved);

  function copyMondayToWeekdays() {
    setWeek(week.map((ranges, i) => (i > 0 && i < 5 ? week[0].map((r) => ({ ...r })) : ranges)));
  }

  return (
    <section className="bg-surf border border-brd rounded-[14px] overflow-hidden">
      <div className="flex flex-wrap gap-[10px] justify-between items-center p-[13px_17px] border-b border-brd">
        <div>
          <div className="text-[0.84rem] font-[600] tracking-[-0.02em] text-tx">Weekly hours</div>
          <div className="text-[0.68rem] text-tx2 mt-[1px]">When you can work each week. Times are at the clinic you&apos;re scheduled at.</div>
        </div>
        <button
          type="button"
          onClick={copyMondayToWeekdays}
          className="h-[28px] px-[10px] rounded-[7px] border border-brd2 bg-transparent flex items-center gap-[5px] text-[0.72rem] font-[500] text-tx2 hover:bg-surf2 cursor-pointer"
        >
          <Copy className="w-[12px] h-[12px]" strokeWidth={2} /> Copy Monday to weekdays
        </button>
      </div>

      {!availability.isSet && (
        <p className="m-[12px_17px_0] text-[0.74rem] text-tx2 bg-surf2 border border-brd rounded-[8px] p-[8px_11px]">
          You haven&apos;t set your availability yet, so managers see you as available any time. Adjust these hours and save.
        </p>
      )}

      <div className="mt-[4px]">
        {WEEKDAY_NAMES.map((name, i) => (
          <WeekdayRow
            key={name}
            name={name}
            ranges={week[i]}
            error={errors[i]}
            onChange={(ranges) => setWeek(week.map((r, j) => (j === i ? ranges : r)))}
          />
        ))}
      </div>

      <div className="flex items-center justify-end gap-[12px] p-[12px_17px] border-t border-brd">
        {save.error && <span className="text-[0.74rem] text-red-500">{apiErrorMessage(save.error, "Couldn't save.")}</span>}
        {save.isSuccess && !dirty && <span className="text-[0.74rem] text-acc">Saved</span>}
        <button
          type="button"
          disabled={!dirty || errors.some(Boolean) || save.isPending}
          onClick={() => save.mutate(toWindows(week))}
          className="h-[36px] px-[16px] rounded-[9px] bg-acc text-[#07090E] text-[0.82rem] font-[600] flex items-center gap-[6px] hover:opacity-85 transition-opacity disabled:opacity-50 border-none cursor-pointer"
        >
          {save.isPending && <Loader2 className="w-[13px] h-[13px] animate-spin" />}
          Save hours
        </button>
      </div>
    </section>
  );
}
