import * as React from "react";
import { router } from "expo-router";
import { View } from "react-native";
import { useAuth } from "@/context/AuthContext";
import { useOrg } from "@/context/OrgContext";
import { apiErrorMessage } from "@/lib/api";
import { managedLocations } from "@/lib/roles";
import { Screen } from "@/components/ui/Screen";
import { Segmented } from "@/components/ui/Segmented";
import { EmptyState, ErrorText, Loading, SectionTitle } from "@/components/ui/States";
import { browserTimeZone, locationTimeZone } from "@/features/schedule/utils/time";
import { OPEN_REQUEST_STATUSES, useShiftRequests, type ShiftRequest } from "../hooks/useShiftRequests";
import { RequestCard } from "./RequestCard";
import { RequestDecisionActions } from "./RequestDecisionActions";
import { SwapAnswerActions } from "./SwapAnswerActions";
import { WithdrawRequestButton } from "./WithdrawRequestButton";

const HISTORY_LIMIT = 30;

/** Pending = still open (awaiting a coworker or a manager); resolved = everything else. Existing statuses only. */
type Filter = "all" | "pending" | "resolved";

/** The Requests tab: swaps waiting on you, requests to review, your open ones, then history. Mirrors web's RequestsView. */
export function RequestsView() {
  const { activeOrg, activeLocId } = useOrg();
  const { profile } = useAuth();
  const orgId = activeOrg?.id ?? null;
  const viewerId = profile?.id ?? null;
  const { data: requests = [], isLoading, error, refetch } = useShiftRequests(orgId, activeLocId);
  const [filter, setFilter] = React.useState<Filter>("all");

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
  const openCount = toAnswer.length + toReview.length + mine.length;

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
        <EmptyState
          framed={false}
          icon="repeat"
          title="No requests yet"
          hint="Need to swap a shift or change your hours? Open one of your upcoming shifts and tap Request a change."
          action={{ label: "View upcoming shifts", onPress: () => router.navigate("/schedule") }}
        />
      ) : (
        <>
          <Segmented<Filter>
            options={[
              { value: "all", label: "All" },
              { value: "pending", label: `Pending${openCount ? ` · ${openCount}` : ""}` },
              { value: "resolved", label: "Resolved" },
            ]}
            value={filter}
            onChange={setFilter}
          />
          {filter !== "resolved" && (
            <>
              {section("Needs your answer", toAnswer, "Coworkers asking to swap with you", (r) => card(r, <SwapAnswerActions orgId={orgId} requestId={r.id} />))}
              {section("To review", toReview, "Approving changes the schedule and tells everyone involved", (r) => card(r, <RequestDecisionActions orgId={orgId} requestId={r.id} />))}
              {section("Your requests", mine, undefined, (r) => card(r, <WithdrawRequestButton orgId={orgId} requestId={r.id} />))}
            </>
          )}
          {filter !== "pending" && section(filter === "resolved" ? "Resolved" : "History", settled, undefined, (r) => card(r))}
          {filter === "pending" && openCount === 0 && <EmptyState icon="check-circle" title="Nothing pending" hint="Requests waiting on you, a coworker or a manager show here." />}
          {filter === "resolved" && settled.length === 0 && <EmptyState icon="archive" title="Nothing resolved yet" hint="Approved, denied and withdrawn requests show here." />}
        </>
      )}
    </Screen>
  );
}
