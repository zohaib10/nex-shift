"use client";

import * as React from "react";
import { Check, Loader2, X } from "lucide-react";
import { inputClass } from "@/features/schedule/components/FormField";
import { apiErrorMessage } from "@/features/team/hooks/useTeam";
import { useDecideShiftRequest } from "../hooks/useShiftRequests";

/** Approve / Deny for a manager, with an optional note the requester sees. */
export function RequestDecisionActions({ orgId, requestId }: { orgId: string; requestId: string }) {
  const decide = useDecideShiftRequest(orgId);
  const [note, setNote] = React.useState("");
  const busy = decide.isPending;
  const send = (approve: boolean) => decide.mutate({ requestId, approve, ...(note.trim() ? { note: note.trim() } : {}) });

  return (
    <div className="flex flex-col gap-[8px]">
      <input
        value={note}
        onChange={(e) => setNote(e.target.value)}
        maxLength={500}
        placeholder="Note to them (optional)"
        className={`${inputClass} !py-[6px] !text-[0.78rem]`}
      />
      <div className="flex gap-[6px]">
        <button
          type="button"
          disabled={busy}
          onClick={() => send(true)}
          className="h-[30px] px-[12px] rounded-[8px] bg-acc text-[#07090E] text-[0.76rem] font-[600] flex items-center gap-[5px] hover:opacity-85 border-none cursor-pointer disabled:opacity-60"
        >
          {busy && decide.variables?.approve ? <Loader2 className="w-[12px] h-[12px] animate-spin" /> : <Check className="w-[12px] h-[12px]" strokeWidth={2.5} />}
          Approve
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => send(false)}
          className="h-[30px] px-[12px] rounded-[8px] border border-brd2 text-tx2 text-[0.76rem] font-[600] flex items-center gap-[5px] bg-transparent cursor-pointer hover:text-red-500 hover:border-red-500 disabled:opacity-60"
        >
          {busy && decide.variables?.approve === false ? <Loader2 className="w-[12px] h-[12px] animate-spin" /> : <X className="w-[12px] h-[12px]" strokeWidth={2.5} />}
          Deny
        </button>
      </div>
      {decide.error && <p className="text-[0.72rem] text-red-500">{apiErrorMessage(decide.error, "Couldn't save your decision.")}</p>}
    </div>
  );
}
