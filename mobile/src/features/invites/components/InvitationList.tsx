import * as React from "react";
import { View } from "react-native";
import { Badge, type Tone } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Segmented } from "@/components/ui/Segmented";
import { EmptyState, Loading } from "@/components/ui/States";
import { Text } from "@/components/ui/Text";
import { INVITE_ROLE_LABEL } from "@/lib/roles";
import { useColors } from "@/theme/useColors";
import { personName, useLocationRequests } from "../hooks/useLocationRequests";
import { effectiveStatus, formatDate, STATUS_FILTERS, type StatusFilter } from "../utils/status";

const TONE: Record<string, Tone> = { pending: "amber", accepted: "acc", expired: "muted", declined: "red" };
const LABEL: Record<StatusFilter, string> = { all: "All", pending: "Pending", accepted: "Accepted", expired: "Expired", declined: "Declined" };

/** Invites to one location (or all the user manages), newest first, filtered by status. Mirrors web's InvitationHistory. */
export function InvitationList({ orgId, locationId }: { orgId: string; locationId: string | null }) {
  const c = useColors();
  const [filter, setFilter] = React.useState<StatusFilter>("all");
  const { data: requests = [], isLoading } = useLocationRequests(orgId, locationId);
  const shown = requests.filter((r) => filter === "all" || effectiveStatus(r) === filter);

  return (
    <>
      <Segmented<StatusFilter> options={STATUS_FILTERS.filter((f) => f !== "declined").map((f) => ({ value: f, label: LABEL[f] }))} value={filter} onChange={setFilter} />
      {isLoading ? (
        <Loading />
      ) : shown.length === 0 ? (
        <EmptyState icon="mail" title={filter === "all" ? "No invites yet" : `No ${LABEL[filter].toLowerCase()} invites`} hint="Invite people with the button above." />
      ) : (
        <Card padded={false}>
          {shown.map((r, i) => {
            const status = effectiveStatus(r);
            const accepted = personName(r.acceptedBy);
            const by = personName(r.invitedBy);
            return (
              <View key={r.id} style={{ padding: 14, gap: 4, borderTopWidth: i ? 1 : 0, borderTopColor: c.brd }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Text weight="600" style={{ flex: 1 }} numberOfLines={1}>{accepted ?? r.email}</Text>
                  <Badge label={status.charAt(0).toUpperCase() + status.slice(1)} tone={TONE[status] ?? "neutral"} />
                </View>
                <Text variant="caption" color="tx2">
                  {INVITE_ROLE_LABEL[r.role]} · {r.location.name}
                  {accepted ? ` · ${r.email}` : ""}
                </Text>
                <Text variant="caption" color="tx3">
                  Sent {formatDate(r.createdAt)}{by ? ` by ${by}` : ""}
                  {status === "pending" ? ` · expires ${formatDate(r.expiresAt)}` : r.respondedAt ? ` · ${formatDate(r.respondedAt)}` : ""}
                </Text>
              </View>
            );
          })}
        </Card>
      )}
    </>
  );
}
