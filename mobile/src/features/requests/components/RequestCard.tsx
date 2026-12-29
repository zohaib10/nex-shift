import type * as React from "react";
import { View } from "react-native";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Text } from "@/components/ui/Text";
import { useColors } from "@/theme/useColors";
import type { ShiftRequest } from "../hooks/useShiftRequests";
import { REQUEST_STATUS_INFO, REQUEST_TYPE_LABEL, personName } from "../utils/labels";
import { RequestShiftLine } from "./RequestShiftLine";

/** One request: what's asked, about which shifts, where it stands, and any actions. Mirrors web's RequestCard. */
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
  locationName?: string;
  actions?: React.ReactNode;
}) {
  const c = useColors();
  const mine = r.requester.id === viewerId;
  const requester = mine ? "You" : personName(r.requester);
  const coworker = r.targetUser ? (r.targetUser.id === viewerId ? "you" : personName(r.targetUser)) : "a coworker";
  const title =
    r.type === "time_off" ? `${requester} asked for time off` : r.type === "time_change" ? `${requester} asked for different times` : `${requester} asked to swap with ${coworker}`;
  const status = REQUEST_STATUS_INFO[r.status];
  const created = new Date(r.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric" });

  return (
    <Card style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 10 }}>
        <View style={{ flexShrink: 1 }}>
          <Text weight="600">{title}</Text>
          <Text variant="caption" color="tx3">{[REQUEST_TYPE_LABEL[r.type], locationName, created].filter(Boolean).join(" · ")}</Text>
        </View>
        <Badge label={status.label} tone={status.tone} />
      </View>

      <View style={{ backgroundColor: c.surf2, borderRadius: 10, padding: 10, gap: 6 }}>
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
      </View>

      {r.reason && <Text variant="small" color="tx2" style={{ fontStyle: "italic" }}>“{r.reason}”</Text>}
      {r.decidedBy && (r.status === "approved" || r.status === "denied") && (
        <Text variant="caption" color="tx3">
          {r.status === "approved" ? "Approved" : "Denied"} by {r.decidedBy.id === viewerId ? "you" : personName(r.decidedBy)}
          {r.decisionNote ? `: “${r.decisionNote}”` : ""}
        </Text>
      )}
      {actions && <View style={{ borderTopWidth: 1, borderTopColor: c.divider, paddingTop: 10 }}>{actions}</View>}
    </Card>
  );
}
