"use client";

import { apiErrorMessage } from "@/features/team/hooks/useTeam";
import { useCancelShiftRequest } from "../hooks/useShiftRequests";

/** The requester takes back a request nobody has answered. */
export function WithdrawRequestButton({ orgId, requestId }: { orgId: string; requestId: string }) {
  const cancel = useCancelShiftRequest(orgId);
  return (
    <div className="flex items-center gap-[10px]">
      <button
        type="button"
        disabled={cancel.isPending}
        onClick={() => cancel.mutate({ requestId })}
        className="text-[0.76rem] font-[500] underline underline-offset-2 bg-transparent border-none cursor-pointer text-tx2 hover:text-red-500 disabled:opacity-60 p-0"
      >
        {cancel.isPending ? "Withdrawing…" : "Withdraw request"}
      </button>
      {cancel.error && <span className="text-[0.72rem] text-red-500">{apiErrorMessage(cancel.error, "Couldn't withdraw it.")}</span>}
    </div>
  );
}
