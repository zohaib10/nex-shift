"use client";

import { Loader2 } from "lucide-react";
import { apiErrorMessage } from "@/features/team/hooks/useTeam";
import { useSwapOptions } from "../hooks/useShiftRequests";
import { personName } from "../utils/labels";
import { RequestShiftLine } from "./RequestShiftLine";

/** Coworkers' shifts to trade for, one pickable row each. Availability clashes are flagged, not hidden. */
export function SwapOptionList({
  orgId,
  shiftId,
  tz,
  selected,
  onSelect,
}: {
  orgId: string;
  shiftId: string;
  tz: string;
  selected: string | null;
  onSelect: (shiftId: string) => void;
}) {
  const { data: options = [], isLoading, error } = useSwapOptions(orgId, shiftId);

  if (isLoading) return <div className="flex justify-center py-[20px]"><Loader2 className="w-[16px] h-[16px] animate-spin text-acc" /></div>;
  if (error) return <p className="text-[0.76rem] text-red-500">{apiErrorMessage(error, "Couldn't load shifts to swap with.")}</p>;
  if (options.length === 0) {
    return (
      <p className="text-[0.76rem] text-tx2 bg-surf2 border border-brd rounded-[8px] p-[10px_12px]">
        No one in the same position has a shift you could trade for in the next four weeks.
      </p>
    );
  }

  return (
    <div role="radiogroup" aria-label="Shift to swap for" className="flex flex-col gap-[6px] max-h-[320px] overflow-y-auto">
      {options.map(({ shift, youUnavailable, theyUnavailable }) => {
        const active = selected === shift.id;
        const name = shift.user ? personName(shift.user) : "Coworker";
        return (
          <button
            key={shift.id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onSelect(shift.id)}
            className={`text-left rounded-[10px] border p-[9px_11px] cursor-pointer transition-colors ${active ? "border-acc bg-acc-bg" : "border-brd bg-bg hover:border-brd2"}`}
          >
            <div className="text-[0.8rem] font-[600] text-tx mb-[3px]">{name}</div>
            <RequestShiftLine shift={shift} tz={tz} />
            {(youUnavailable || theyUnavailable) && (
              <div className="text-[0.68rem] text-[#FFB000] mt-[4px]">
                {youUnavailable && theyUnavailable
                  ? "Outside both your availabilities"
                  : youUnavailable
                    ? "Outside your availability"
                    : `Outside ${shift.user?.firstName || "their"}'s availability`}
              </div>
            )}
          </button>
        );
      })}
    </div>
  );
}
