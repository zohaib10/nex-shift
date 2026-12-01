import type * as React from "react";
import type { ShiftRequest } from "../hooks/useShiftRequests";
import { REQUEST_TYPE_LABEL, personName } from "../utils/labels";
import { RequestShiftLine } from "./RequestShiftLine";
import { RequestStatusBadge } from "./RequestStatusBadge";

/** One request: what's asked, about which shifts, where it stands, and any actions. */
export function RequestCard({
  request: r,
  tz,
  viewerId,
  locationName,
  actions,
}: {
  request: ShiftRequest;
  tz: string;
  viewerId: string | null;
  /** Shown when looking across locations. */
  locationName?: string;
  actions?: React.ReactNode;
}) {
  const mine = r.requester.id === viewerId;
  const requester = mine ? "You" : personName(r.requester);
  const coworker = r.targetUser ? (r.targetUser.id === viewerId ? "you" : personName(r.targetUser)) : "a coworker";
  const title =
    r.type === "time_off"
      ? `${requester} asked for time off`
      : r.type === "time_change"
        ? `${requester} asked for different times`
        : `${requester} asked to swap with ${coworker}`;

  return (
    <div className="bg-surf border border-brd rounded-[14px] p-[13px_15px] flex flex-col gap-[9px]">
      <div className="flex items-start justify-between gap-[10px]">
        <div className="min-w-0">
          <div className="text-[0.84rem] font-[600] text-tx">{title}</div>
          <div className="text-[0.68rem] text-tx3 mt-[1px]">
            {REQUEST_TYPE_LABEL[r.type]}
            {locationName ? ` · ${locationName}` : ""}
            {" · "}
            {new Date(r.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
          </div>
        </div>
        <RequestStatusBadge status={r.status} />
      </div>

      <div className="flex flex-col gap-[5px] bg-surf2 rounded-[9px] p-[9px_11px]">
        {r.type === "swap" && r.targetShift ? (
          <>
            <RequestShiftLine label={mine ? "You give" : "Gives"} shift={r.shift} tz={tz} />
            <RequestShiftLine label={mine ? "You take" : "Takes"} shift={r.targetShift} tz={tz} />
          </>
        ) : r.type === "time_change" && r.proposedStartsAt && r.proposedEndsAt ? (
          <>
            <RequestShiftLine label="Now" shift={r.shift} tz={tz} struck={r.status === "approved"} />
            <RequestShiftLine label="Asked" shift={{ ...r.shift, startsAt: r.proposedStartsAt, endsAt: r.proposedEndsAt }} tz={tz} />
          </>
        ) : (
          <RequestShiftLine shift={r.shift} tz={tz} />
        )}
      </div>

      {r.reason && <p className="text-[0.76rem] text-tx2 italic">&ldquo;{r.reason}&rdquo;</p>}
      {r.decidedBy && (r.status === "approved" || r.status === "denied") && (
        <p className="text-[0.72rem] text-tx3">
          {r.status === "approved" ? "Approved" : "Denied"} by {r.decidedBy.id === viewerId ? "you" : personName(r.decidedBy)}
          {r.decisionNote ? `: “${r.decisionNote}”` : ""}
        </p>
      )}
      {actions && <div className="pt-[9px] border-t border-brd">{actions}</div>}
    </div>
  );
}
