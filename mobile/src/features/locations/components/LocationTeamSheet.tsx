import { View } from "react-native";
import type { OrgLocation } from "@/context/OrgContext";
import { LOCATION_ROLE_LABEL } from "@/lib/roles";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Sheet } from "@/components/ui/Sheet";
import { EmptyState, ErrorText, Loading } from "@/components/ui/States";
import { Text } from "@/components/ui/Text";
import { apiErrorMessage, useTeam } from "@/features/team/hooks/useTeam";
import { useColors } from "@/theme/useColors";
import { membersAt } from "../utils/team";

/** Location details → Assigned team: who's placed here, to look at. Changing who works where stays in Team → Team members. */
export function LocationTeamSheet({ orgId, location, onClose }: { orgId: string; location: OrgLocation; onClose: () => void }) {
  const c = useColors();
  const team = useTeam(orgId);
  const people = team.data ? membersAt(team.data, location.id) : [];
  return (
    <Sheet visible onClose={onClose} title={`Team at ${location.name}`}>
      {team.isLoading ? (
        <Loading />
      ) : team.error ? (
        <ErrorText message={apiErrorMessage(team.error, "Couldn't load the team.")} />
      ) : people.length === 0 ? (
        <EmptyState icon="users" title="No one assigned yet" hint="Place people here from Team → Team members." />
      ) : (
        <>
          <Card padded={false}>
            {people.map((m, i) => (
              <View key={m.userId} style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 14, borderTopWidth: i ? 1 : 0, borderTopColor: c.brd }}>
                <View style={{ flex: 1 }}>
                  <Text weight="500">{`${m.firstName} ${m.lastName}`.trim() || m.email}</Text>
                  <Text variant="caption" color="tx2">{m.email}</Text>
                </View>
                <Badge label={LOCATION_ROLE_LABEL[m.locationRole]} tone={m.locationRole === "manager" ? "acc" : "neutral"} />
              </View>
            ))}
          </Card>
          <Text variant="caption" color="tx3">Admins work at every location and aren&apos;t listed. Change who works where in Team → Team members.</Text>
        </>
      )}
    </Sheet>
  );
}
