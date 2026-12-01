import type * as React from "react";
import { View } from "react-native";
import { useAuth } from "@/context/AuthContext";
import { useOrg } from "@/context/OrgContext";
import { apiErrorMessage } from "@/lib/api";
import { managedLocations } from "@/lib/roles";
import { Screen } from "@/components/ui/Screen";
import { EmptyState, ErrorText, Loading, SectionTitle } from "@/components/ui/States";
import { browserTimeZone, locationTimeZone } from "@/features/schedule/utils/time";
import { OPEN_REQUEST_STATUSES, useShiftRequests, type ShiftRequest } from "../hooks/useShiftRequests";
import { RequestCard } from "./RequestCard";
import { RequestDecisionActions } from "./RequestDecisionActions";
import { SwapAnswerActions } from "./SwapAnswerActions";
import { WithdrawRequestButton } from "./WithdrawRequestButton";

const HISTORY_LIMIT = 30;

/** The Requests tab: swaps waiting on you, requests to review, your open ones, then history. Mirrors web's RequestsView. */
export function RequestsView() {
  const { activeOrg, activeLocId } = useOrg();
  const { profile } = useAuth();
  const orgId = activeOrg?.id ?? null;
  const viewerId = profile?.id ?? null;
  const { data: requests = [], isLoading, error, refetch } = useShiftRequests(orgId, activeLocId);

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
  const section = (title: string, list: ShiftRequest[], hint: string | undefined, render: (r: ShiftRequest) => React.ReactNode) =>
    list.length > 0 && (
      <View style={{ gap: 10 }}>
        <SectionTitle title={`${title} · ${list.length}`} hint={hint} />
        {list.map(render)}
      </View>
    );

  if (!orgId) return null;
  return (
    <Screen onRefresh={refetch}>
      <ErrorText message={error ? apiErrorMessage(error, "Couldn't load requests.") : null} />
      {isLoading ? (
        <Loading />
      ) : requests.length === 0 && !error ? (
        <EmptyState icon="repeat" title="No requests yet" hint="To ask for time off, different hours or a swap, open one of your upcoming shifts and tap Request a change." />
      ) : (
        <>
          {section("Needs your answer", toAnswer, "Coworkers asking to swap with you", (r) => card(r, <SwapAnswerActions orgId={orgId} requestId={r.id} />))}
          {section("To review", toReview, "Approving changes the schedule and tells everyone involved", (r) => card(r, <RequestDecisionActions orgId={orgId} requestId={r.id} />))}
          {section("Your requests", mine, undefined, (r) => card(r, <WithdrawRequestButton orgId={orgId} requestId={r.id} />))}
          {section("History", settled, undefined, (r) => card(r))}
        </>
      )}
    </Screen>
  );
}
