import * as React from "react";
import { View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useOrg } from "@/context/OrgContext";
import { isOrgAdmin } from "@/lib/roles";
import { MenuCard } from "@/components/ui/MenuCard";
import { MenuRow } from "@/components/ui/MenuRow";
import { Screen } from "@/components/ui/Screen";
import { EmptyState, SectionTitle } from "@/components/ui/States";
import { Text } from "@/components/ui/Text";
import { summarizeHours, timeZoneName } from "../utils/hours";
import { formatAddress } from "../utils/team";
import { LocationEditorSheet } from "./LocationEditorSheet";
import { LocationHoursSheet } from "./LocationHoursSheet";
import { LocationTeamSheet } from "./LocationTeamSheet";

/** Locations → one location: its name and address, opening hours and who works there. Admins only. */
export function LocationDetailsView() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { activeOrg } = useOrg();
  const [sheet, setSheet] = React.useState<"info" | "hours" | "team" | null>(null);
  // Only the active org's locations: another org's id (or one since deleted) finds nothing.
  const location = activeOrg?.locations.find((l) => l.id === id);

  if (!activeOrg || !isOrgAdmin(activeOrg.role)) {
    return (
      <Screen>
        <EmptyState icon="lock" title="Admins only" hint="Organization owners and admins manage locations." />
      </Screen>
    );
  }
  if (!location) {
    return (
      <Screen>
        <EmptyState icon="map-pin" title="Location not found" hint={`It isn't one of ${activeOrg.name}'s locations.`} />
      </Screen>
    );
  }
  const address = formatAddress(location);

  return (
    <Screen>
      <View>
        <Text variant="title">{location.name}</Text>
        <Text color="tx2" style={{ marginTop: 2 }}>{activeOrg.name}</Text>
      </View>

      <SectionTitle title="General" />
      <MenuCard>
        <MenuRow
          icon="map-pin"
          label="Location information"
          hint={[address || "No address yet", location.timezone ? timeZoneName(location.timezone) : "No time zone"].join(" · ")}
          onPress={() => setSheet("info")}
        />
        <MenuRow
          icon="clock"
          label="Operating hours"
          hint={location.hours?.length ? summarizeHours(location.hours) : "Not set: coverage gaps can't be tracked"}
          onPress={() => setSheet("hours")}
        />
        <MenuRow icon="users" label="Assigned team" hint="People who work at this location" onPress={() => setSheet("team")} />
      </MenuCard>

      {/* Mounted only while open, so each opening starts from the saved values. */}
      {sheet === "info" && <LocationEditorSheet visible orgId={activeOrg.id} location={location} onClose={() => setSheet(null)} />}
      {sheet === "hours" && <LocationHoursSheet visible orgId={activeOrg.id} location={location} onClose={() => setSheet(null)} />}
      {sheet === "team" && <LocationTeamSheet orgId={activeOrg.id} location={location} onClose={() => setSheet(null)} />}
    </Screen>
  );
}
