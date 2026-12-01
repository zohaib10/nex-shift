"use client";

import type * as React from "react";
import { ClipboardList, Loader2 } from "lucide-react";
import { useOrg } from "@/context/OrgContext";
import { managedLocations } from "@/lib/roles";
import { useMe } from "@/features/settings/hooks/usePreferences";
import { browserTimeZone, locationTimeZone } from "@/features/schedule/utils/time";
import { apiErrorMessage } from "@/features/team/hooks/useTeam";
import { OPEN_REQUEST_STATUSES, useShiftRequests, type ShiftRequest } from "../hooks/useShiftRequests";
import { RequestCard } from "./RequestCard";
import { RequestDecisionActions } from "./RequestDecisionActions";
import { RequestsSection } from "./RequestsSection";
import { SwapAnswerActions } from "./SwapAnswerActions";
import { WithdrawRequestButton } from "./WithdrawRequestButton";

const HISTORY_LIMIT = 30;

/**
 * The Requests page: swaps waiting on the caller, requests waiting on them as
 * a manager, their own open requests, then everything already settled.
 */
export function RequestsView() {
  const { activeOrg, activeLocId } = useOrg();
  const orgId = activeOrg?.id ?? null;
  const { data: me } = useMe();
  const viewerId = me?.id ?? null;
  const { data: requests = [], isLoading, error } = useShiftRequests(orgId, activeLocId);

  const locations = activeOrg?.locations ?? [];
  const managed = new Set(managedLocations(activeOrg).map((l) => l.id));
  const location = (id: string) => locations.find((l) => l.id === id);
  const tzOf = (id: string) => (location(id) ? locationTimeZone(location(id)) : browserTimeZone());
  const isOpen = (r: ShiftRequest) => OPEN_REQUEST_STATUSES.includes(r.status);

  const toAnswer = requests.filter((r) => r.status === "awaiting_coworker" && r.targetUser?.id === viewerId);
  const toReview = requests.filter((r) => r.status === "pending" && managed.has(r.locationId));
  const reviewIds = new Set(toReview.map((r) => r.id));
  const mine = requests.filter((r) => r.requester.id === viewerId && isOpen(r) && !reviewIds.has(r.id));
  const settled = requests.filter((r) => !isOpen(r)).slice(0, HISTORY_LIMIT);

  const card = (r: ShiftRequest, actions?: React.ReactNode) => (
    <RequestCard
      key={r.id}
      request={r}
      tz={tzOf(r.locationId)}
      viewerId={viewerId}
      locationName={!activeLocId && locations.length > 1 ? location(r.locationId)?.name : undefined}
      actions={actions}
    />
  );

  if (!orgId) return null;
  if (isLoading) return <div className="flex justify-center py-[48px]"><Loader2 className="w-[18px] h-[18px] animate-spin text-acc" /></div>;

  return (
    <div className="max-w-[1100px]">
      {error && <p className="text-[0.8rem] text-red-500 mb-[10px]">{apiErrorMessage(error, "Couldn't load requests.")}</p>}

      {requests.length === 0 && !error ? (
        <div className="bg-surf border border-brd rounded-[14px] flex flex-col items-center justify-center py-[40px] px-[24px] text-center">
          <div className="w-[40px] h-[40px] rounded-[10px] bg-acc-bg flex items-center justify-center mb-[12px]">
            <ClipboardList className="w-[18px] h-[18px] text-acc" strokeWidth={2} />
          </div>
          <div className="text-[0.86rem] font-[600] text-tx mb-[6px]">No requests yet</div>
          <div className="text-[0.75rem] text-tx2 max-w-[300px]">
            To ask for time off, different hours or a swap, open one of your upcoming shifts and choose Request a change.
          </div>
        </div>
      ) : (
        <>
          <RequestsSection title="Needs your answer" hint="Coworkers asking to swap with you" count={toAnswer.length}>
            {toAnswer.map((r) => card(r, <SwapAnswerActions orgId={orgId} requestId={r.id} />))}
          </RequestsSection>
          <RequestsSection title="To review" hint="Approving changes the schedule and tells everyone involved" count={toReview.length}>
            {toReview.map((r) => card(r, <RequestDecisionActions orgId={orgId} requestId={r.id} />))}
          </RequestsSection>
          <RequestsSection title="Your requests" count={mine.length}>
            {mine.map((r) => card(r, <WithdrawRequestButton orgId={orgId} requestId={r.id} />))}
          </RequestsSection>
          <RequestsSection title="History" count={settled.length}>
            {settled.map((r) => card(r))}
          </RequestsSection>
        </>
      )}
    </div>
  );
}
