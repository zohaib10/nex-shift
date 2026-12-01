import { View } from "react-native";
import { useOrg } from "@/context/OrgContext";
import { managedLocations } from "@/lib/roles";
import { Screen } from "@/components/ui/Screen";
import { EmptyState } from "@/components/ui/States";
import { Text } from "@/components/ui/Text";
import { LocationList } from "@/features/dashboard/components/LocationList";
import { MySchedule } from "./MySchedule";
import { ScheduleDayBoard } from "./ScheduleDayBoard";

/**
 * Managers of the selected location get its day board; managers looking at
 * all locations pick one; everyone else sees their own shifts. Same split as web's schedule page.
 */
export function ScheduleTab() {
  const { activeOrg, activeLocId, setActiveLocId } = useOrg();
  if (!activeOrg) return <Screen><EmptyState icon="calendar" title="No organization yet" hint="Join or create one on the web to see a schedule." /></Screen>;

  const managed = managedLocations(activeOrg);
  const location = activeOrg.locations.find((l) => l.id === activeLocId);
  if (location && managed.some((l) => l.id === location.id)) {
    return <ScheduleDayBoard key={location.id} orgId={activeOrg.id} location={location} />;
  }
  if (!location && managed.length > 0) {
    return (
      <Screen>
        <View style={{ gap: 4 }}>
          <Text variant="title">Pick a location</Text>
          <Text color="tx2">The schedule is built one location at a time.</Text>
        </View>
        <LocationList locations={managed} onPick={setActiveLocId} />
      </Screen>
    );
  }
  return <MySchedule orgId={activeOrg.id} locations={activeOrg.locations} locationId={location?.id ?? null} />;
}
