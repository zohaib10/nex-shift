"use client";

import { Check, Loader2, X } from "lucide-react";
import { apiErrorMessage } from "@/features/team/hooks/useTeam";
import { useRespondToSwap } from "../hooks/useShiftRequests";

/** The coworker's answer to a swap. Agreeing sends it to a manager; it doesn't change anything yet. */
export function SwapAnswerActions({ orgId, requestId }: { orgId: string; requestId: string }) {
  const respond = useRespondToSwap(orgId);
  const busy = respond.isPending;
  return (
    <div className="flex flex-col gap-[6px]">
      <p className="text-[0.72rem] text-tx2">If you agree, a manager still has to approve it.</p>
      <div className="flex gap-[6px]">
        <button
          type="button"
          disabled={busy}
          onClick={() => respond.mutate({ requestId, accept: true })}
          className="h-[30px] px-[12px] rounded-[8px] bg-acc text-[#07090E] text-[0.76rem] font-[600] flex items-center gap-[5px] hover:opacity-85 border-none cursor-pointer disabled:opacity-60"
        >
          {busy && respond.variables?.accept ? <Loader2 className="w-[12px] h-[12px] animate-spin" /> : <Check className="w-[12px] h-[12px]" strokeWidth={2.5} />}
          Agree to swap
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => respond.mutate({ requestId, accept: false })}
          className="h-[30px] px-[12px] rounded-[8px] border border-brd2 text-tx2 text-[0.76rem] font-[600] flex items-center gap-[5px] bg-transparent cursor-pointer hover:text-red-500 hover:border-red-500 disabled:opacity-60"
        >
          {busy && respond.variables?.accept === false ? <Loader2 className="w-[12px] h-[12px] animate-spin" /> : <X className="w-[12px] h-[12px]" strokeWidth={2.5} />}
          Decline
        </button>
      </div>
      {respond.error && <p className="text-[0.72rem] text-red-500">{apiErrorMessage(respond.error, "Couldn't send your answer.")}</p>}
    </div>
  );
}
