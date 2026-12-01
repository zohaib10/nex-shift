"use client";

import * as React from "react";
import { Loader2 } from "lucide-react";
import { TimePicker } from "@/components/ui/TimePicker";
import { FormField, inputClass } from "@/features/schedule/components/FormField";
import type { Shift } from "@/features/schedule/hooks/useShifts";
import { addDays, dateKeyIn, formatHours, hoursBetween, timeIn, zonedToUtc } from "@/features/schedule/utils/time";
import { apiErrorMessage } from "@/features/team/hooks/useTeam";
import { useCreateShiftRequest, type NewShiftRequest, type ShiftRequestType } from "../hooks/useShiftRequests";
import { REQUEST_TYPE_LABEL } from "../utils/labels";
import { RequestShiftLine } from "./RequestShiftLine";
import { SwapOptionList } from "./SwapOptionList";

const TYPES: { value: ShiftRequestType; hint: string }[] = [
  { value: "time_off", hint: "You can't work it. If approved, it becomes an open shift." },
  { value: "time_change", hint: "Ask to work different hours on the same day." },
  { value: "swap", hint: "Trade it for a coworker's shift. They agree first, then a manager approves." },
];

/** A staff member asks to change one of their shifts. */
export function ShiftRequestForm({ orgId, shift, tz, onDone }: { orgId: string; shift: Shift; tz: string; onDone: () => void }) {
  const [type, setType] = React.useState<ShiftRequestType>("time_off");
  const [reason, setReason] = React.useState("");
  const day = dateKeyIn(shift.startsAt, tz);
  const [start, setStart] = React.useState(timeIn(shift.startsAt, tz));
  const [end, setEnd] = React.useState(timeIn(shift.endsAt, tz));
  const [targetShiftId, setTargetShiftId] = React.useState<string | null>(null);
  const create = useCreateShiftRequest(orgId);

  // An end at or before the start runs past midnight, as in the shift form.
  const overnight = end <= start;
  const startsAt = zonedToUtc(day, start, tz).toISOString();
  const endsAt = zonedToUtc(overnight ? addDays(day, 1) : day, end, tz).toISOString();
  const unchanged = startsAt === new Date(shift.startsAt).toISOString() && endsAt === new Date(shift.endsAt).toISOString();
  const ready = type === "time_off" || (type === "time_change" && !unchanged) || (type === "swap" && !!targetShiftId);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!ready) return;
    const base = { shiftId: shift.id, ...(reason.trim() ? { reason: reason.trim() } : {}) };
    const body: NewShiftRequest =
      type === "time_off"
        ? { ...base, type }
        : type === "time_change"
          ? { ...base, type, startsAt, endsAt }
          : { ...base, type, targetShiftId: targetShiftId! };
    create.mutate(body, { onSuccess: onDone });
  }

  return (
    <form onSubmit={submit} className="flex-1 flex flex-col min-h-0">
      <div className="flex-1 overflow-y-auto p-[18px] space-y-[16px]">
        <div className="bg-surf2 border border-brd rounded-[10px] p-[10px_12px]">
          <div className="text-[0.62rem] font-[600] uppercase tracking-[0.07em] text-tx3 mb-[4px]">Your shift</div>
          <RequestShiftLine shift={shift} tz={tz} />
        </div>

        <FormField label="What do you need?" as="div">
          <div role="radiogroup" className="grid grid-cols-3 gap-[6px]">
            {TYPES.map((t) => (
              <button
                key={t.value}
                type="button"
                role="radio"
                aria-checked={type === t.value}
                onClick={() => setType(t.value)}
                className={`h-[34px] rounded-[8px] border text-[0.76rem] font-[600] cursor-pointer transition-colors ${
                  type === t.value ? "border-acc bg-acc-bg text-tx" : "border-brd2 bg-transparent text-tx2 hover:text-tx"
                }`}
              >
                {REQUEST_TYPE_LABEL[t.value]}
              </button>
            ))}
          </div>
          <span className="block text-[0.7rem] text-tx3 mt-[6px]">{TYPES.find((t) => t.value === type)!.hint}</span>
        </FormField>

        {type === "time_change" && (
          <>
            <div className="grid grid-cols-2 gap-[10px]">
              <FormField label="Start" as="div">
                <TimePicker value={start} onChange={setStart} />
              </FormField>
              <FormField label="End" as="div">
                <TimePicker value={end} onChange={setEnd} />
              </FormField>
            </div>
            <p className="text-[0.72rem] text-tx3 -mt-[8px]">
              {unchanged ? "Pick times different from your shift." : `${formatHours(hoursBetween(startsAt, endsAt))}${overnight ? " · ends the next day" : ""}`}
            </p>
          </>
        )}

        {type === "swap" && (
          <FormField label="Swap for" as="div">
            <SwapOptionList orgId={orgId} shiftId={shift.id} tz={tz} selected={targetShiftId} onSelect={setTargetShiftId} />
          </FormField>
        )}

        <FormField label="Reason">
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={500}
            rows={3}
            placeholder="Optional, e.g. a family appointment"
            className={`${inputClass} resize-none`}
          />
        </FormField>

        {create.error && <p className="text-[0.78rem] text-red-500">{apiErrorMessage(create.error, "Couldn't send your request.")}</p>}
      </div>

      <div className="p-[14px_18px] border-t border-brd shrink-0">
        <button
          type="submit"
          disabled={!ready || create.isPending}
          className="w-full h-[42px] rounded-[10px] bg-acc text-[#07090E] text-[0.88rem] font-[600] flex items-center justify-center gap-[6px] hover:opacity-85 transition-opacity disabled:opacity-60 cursor-pointer border-none"
        >
          {create.isPending ? <Loader2 className="w-[15px] h-[15px] animate-spin" strokeWidth={2} /> : type === "swap" ? "Ask to swap" : "Send request"}
        </button>
      </div>
    </form>
  );
}
