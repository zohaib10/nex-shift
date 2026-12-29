import { Check, LoaderCircle, X } from "lucide-react";
import type { AssistantAction } from "../types";

const STATUS: Record<AssistantAction["status"], string> = {
  pending: "Waiting for your answer",
  executing: "Making the change…",
  succeeded: "Done",
  failed: "Didn’t go through",
  cancelled: "Cancelled",
  expired: "Expired: ask again for a fresh one",
};

/** A proposed change: exactly what will happen, and Confirm / Cancel while it's pending. */
export function AssistantActionCard({
  action,
  deciding,
  onDecide,
}: {
  action: AssistantAction;
  deciding: boolean;
  onDecide: (decision: "confirm" | "cancel") => void;
}) {
  // The server marks it expired when messages load, and refuses an expired confirm.
  const status = action.status;
  const open = status === "pending";
  return (
    <div className="mt-2 rounded-[10px] border border-acc-brd bg-acc-bg p-3">
      <p className="text-[0.68rem] font-semibold uppercase tracking-[0.08em] text-acc">Proposed change</p>
      <p className="mt-1 text-[0.82rem] text-tx">{action.summary}</p>
      {open ? (
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            disabled={deciding}
            onClick={() => onDecide("confirm")}
            className="inline-flex h-[32px] items-center gap-1.5 rounded-[8px] bg-acc px-3 text-[0.8rem] font-semibold text-white disabled:opacity-60 cursor-pointer [[data-theme=dark]_&]:text-[#04120D]"
          >
            {deciding ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
            Confirm
          </button>
          <button
            type="button"
            disabled={deciding}
            onClick={() => onDecide("cancel")}
            className="inline-flex h-[32px] items-center gap-1.5 rounded-[8px] border border-brd2 px-3 text-[0.8rem] text-tx2 hover:text-tx disabled:opacity-60 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
            Cancel
          </button>
        </div>
      ) : (
        <p className={`mt-2 text-[0.75rem] ${status === "failed" ? "text-red-500" : "text-tx3"}`}>{STATUS[status]}</p>
      )}
    </div>
  );
}
