"use client";

import * as React from "react";
import { Check, Loader2, X } from "lucide-react";
import { apiErrorMessage } from "@/features/team/hooks/useTeam";
import { useRespondToShift } from "../hooks/useShifts";

/**
 * Accept / Decline for a shift scheduled outside someone's availability.
 * Declining asks for a second click, since the shift goes back to open.
 */
export function ShiftResponseActions({ orgId, shiftId }: { orgId: string | null; shiftId: string }) {
  const respond = useRespondToShift(orgId);
  const [confirmDecline, setConfirmDecline] = React.useState(false);
  const busy = respond.isPending;

  return (
    <div className="flex flex-col gap-[6px]">
      <p className="text-[0.72rem] text-tx2">This is outside your availability. Can you work it?</p>
      <div className="flex gap-[6px]">
        <button
          type="button"
          disabled={busy}
          onClick={() => respond.mutate({ shiftId, accept: true })}
          className="h-[30px] px-[12px] rounded-[8px] bg-acc text-[#07090E] text-[0.76rem] font-[600] flex items-center gap-[5px] hover:opacity-85 border-none cursor-pointer disabled:opacity-60"
        >
          {busy && respond.variables?.accept ? <Loader2 className="w-[12px] h-[12px] animate-spin" /> : <Check className="w-[12px] h-[12px]" strokeWidth={2.5} />}
          Accept
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => (confirmDecline ? respond.mutate({ shiftId, accept: false }) : setConfirmDecline(true))}
          className={`h-[30px] px-[12px] rounded-[8px] border text-[0.76rem] font-[600] flex items-center gap-[5px] bg-transparent cursor-pointer disabled:opacity-60 ${
            confirmDecline ? "border-red-500 text-red-500" : "border-brd2 text-tx2 hover:text-red-500 hover:border-red-500"
          }`}
        >
          {busy && respond.variables?.accept === false ? <Loader2 className="w-[12px] h-[12px] animate-spin" /> : <X className="w-[12px] h-[12px]" strokeWidth={2.5} />}
          {confirmDecline ? "Click again to decline" : "Decline"}
        </button>
      </div>
      {respond.error && <p className="text-[0.72rem] text-red-500">{apiErrorMessage(respond.error, "Couldn't send your answer.")}</p>}
    </div>
  );
}
