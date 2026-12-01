"use client";

import * as React from "react";
import { Check, Copy, Loader2 } from "lucide-react";
import { SlidePanel } from "@/components/ui/SlidePanel";
import { WeekdayRow } from "@/components/weekly-hours/WeekdayRow";
import { useOrg, type OrgLocation } from "@/context/OrgContext";
import { apiErrorMessage } from "@/features/team/hooks/useTeam";
import { DEFAULT_WEEK, dayError, toDraft, toWindows, type DraftWeek } from "@/lib/weekly-hours/draft";
import { WEEKDAY_NAMES } from "@/lib/weekly-hours/minutes";
import { useSetLocationHours } from "../hooks/useSetLocationHours";

/**
 * When a location is open each week, in its own timezone. Coverage gaps are
 * measured against these: open time with nobody on a published shift.
 */
export function LocationHoursPanel({
  open,
  onClose,
  orgId,
  location,
}: {
  open: boolean;
  onClose: () => void;
  orgId: string | null;
  location: OrgLocation | null | undefined;
}) {
  const { updateLocationInOrg } = useOrg();
  const save = useSetLocationHours(orgId);
  const [week, setWeek] = React.useState<DraftWeek>(DEFAULT_WEEK);
  const { reset } = save;

  // Start from what's saved (or Mon–Fri 9–5) each time it opens.
  React.useEffect(() => {
    if (!open) return;
    setWeek(location?.hours?.length ? toDraft(location.hours) : DEFAULT_WEEK);
    reset();
  }, [open, location, reset]);

  const errors = week.map(dayError);
  const tz = location?.timezone;

  function copyMondayToWeekdays() {
    setWeek(week.map((ranges, i) => (i > 0 && i < 5 ? week[0].map((r) => ({ ...r })) : ranges)));
  }

  function handleSave() {
    if (!location || !orgId) return;
    save.mutate(
      { locationId: location.id, windows: toWindows(week) },
      {
        onSuccess: (saved) => {
          updateLocationInOrg(orgId, saved);
          onClose();
        },
      }
    );
  }

  return (
    <SlidePanel open={open} onClose={onClose} title={location ? `Opening hours · ${location.name}` : "Opening hours"}>
      <div className="flex-1 overflow-y-auto p-[18px]">
        <p className="text-[0.78rem] text-tx2 leading-[1.55] mb-[12px]">
          When this location is open{tz ? <>, in its local time (<span className="text-tx">{tz.replace(/_/g, " ")}</span>)</> : ""}.
          Any open time with nobody on a published shift shows as a coverage gap.
        </p>
        <button
          type="button"
          onClick={copyMondayToWeekdays}
          className="h-[28px] px-[10px] mb-[4px] rounded-[7px] border border-brd2 bg-transparent flex items-center gap-[5px] text-[0.72rem] font-[500] text-tx2 hover:bg-surf2 cursor-pointer"
        >
          <Copy className="w-[12px] h-[12px]" strokeWidth={2} /> Copy Monday to weekdays
        </button>
        {WEEKDAY_NAMES.map((name, i) => (
          <WeekdayRow
            key={name}
            compact
            name={name}
            ranges={week[i]}
            error={errors[i]}
            onLabel="Open"
            offLabel="Closed"
            onChange={(ranges) => setWeek(week.map((r, j) => (j === i ? ranges : r)))}
          />
        ))}
      </div>

      <div className="p-[14px_18px] border-t border-brd shrink-0">
        {save.error && <p className="text-[0.76rem] text-red-500 mb-[8px]">{apiErrorMessage(save.error, "Couldn't save the hours.")}</p>}
        <button
          type="button"
          onClick={handleSave}
          disabled={save.isPending || errors.some(Boolean) || !location}
          className="w-full h-[42px] rounded-[10px] bg-acc text-[#07090E] text-[0.88rem] font-[600] flex items-center justify-center gap-[6px] hover:opacity-85 transition-opacity disabled:opacity-60 cursor-pointer border-none"
        >
          {save.isPending ? (
            <Loader2 className="w-[15px] h-[15px] animate-spin" strokeWidth={2} />
          ) : (
            <>
              <Check className="w-[14px] h-[14px]" strokeWidth={2.5} /> Save hours
            </>
          )}
        </button>
      </div>
    </SlidePanel>
  );
}
