import { Pressable, View } from "react-native";
import { router } from "expo-router";
import type { OrgLocation } from "@/context/OrgContext";
import { EmptyState, Loading, SectionTitle } from "@/components/ui/States";
import { Text } from "@/components/ui/Text";
import { useShifts } from "../hooks/useShifts";
import { useNow } from "../hooks/useNow";
import { locationTimeZone } from "../utils/time";
import { ShiftCard } from "./ShiftCard";
import { myShiftActions } from "./myShiftActions";

const LOOKAHEAD_DAYS = 14;

/** Your published shifts for the next two weeks, one card each. Mirrors web's MyShiftTiles. */
export function MyUpcomingShifts({ orgId, locations }: { orgId: string; locations: OrgLocation[] }) {
  const now = useNow();
  // Whole hours keep the query key stable between minute ticks.
  const hour = new Date(now);
  hour.setMinutes(0, 0, 0);
  const range = {
    from: new Date(hour.getTime() - 86_400_000).toISOString(),
    to: new Date(hour.getTime() + LOOKAHEAD_DAYS * 86_400_000).toISOString(),
  };
  // Without a location, the API returns only your own published shifts.
  const { data: shifts = [], isLoading } = useShifts(orgId, range, null, 60_000);
  const upcoming = shifts.filter((s) => new Date(s.endsAt) > now);
  const location = (id: string) => locations.find((l) => l.id === id);

  return (
    <View style={{ gap: 10 }}>
      <SectionTitle
        title="Your shifts"
        hint={`Next ${LOOKAHEAD_DAYS} days`}
        right={
          <Pressable onPress={() => router.push("/schedule")} hitSlop={8}>
            <Text variant="small" color="acc" weight="500">Full schedule →</Text>
          </Pressable>
        }
      />
      {isLoading ? (
        <Loading />
      ) : upcoming.length === 0 ? (
        <EmptyState icon="calendar" title="No upcoming shifts" hint="Your shifts show up here once a manager publishes the schedule." />
      ) : (
        upcoming.map((s) => {
          const tz = locationTimeZone(location(s.locationId));
          return (
            <ShiftCard
              key={s.id}
              shift={s}
              tz={tz}
              locationName={locations.length > 1 ? location(s.locationId)?.name : undefined}
              now={now}
              actions={myShiftActions(orgId, s, tz, now)}
            />
          );
        })
      )}
    </View>
  );
}
