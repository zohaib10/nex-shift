import { router } from "expo-router";
import { View } from "react-native";
import { useAuth } from "@/context/AuthContext";
import { useOrg } from "@/context/OrgContext";
import { apiErrorMessage } from "@/lib/api";
import { Card } from "@/components/ui/Card";
import { Screen } from "@/components/ui/Screen";
import { ErrorText, Loading, SectionTitle } from "@/components/ui/States";
import { Text } from "@/components/ui/Text";
import { TextAction } from "@/components/ui/TextAction";
import { SwapRequestsPrompt } from "@/features/requests/components/SwapRequestsPrompt";
import { ShiftCard } from "@/features/schedule/components/ShiftCard";
import { myShiftActions } from "@/features/schedule/components/myShiftActions";
import { browserTimeZone, locationTimeZone } from "@/features/schedule/utils/time";
import { useQueryClient } from "@tanstack/react-query";
import { useMyWeek } from "../hooks/useMyWeek";
import { AvailabilityNudge } from "./AvailabilityNudge";
import { Greeting } from "./Greeting";
import { LocationList } from "./LocationList";
import { NoShiftToday } from "./NoShiftToday";
import { WeekSummary } from "./WeekSummary";

const UPCOMING_SHOWN = 3;

/**
 * Staff's Home: their day and week, not the org's. Greeting, today's
 * shift(s), this week in numbers, the next few shifts (the full list is on
 * Schedule), then where they work. Mirrors web's StaffDashboard.
 */
export function StaffHome() {
  const { activeOrg } = useOrg();
  const { profile } = useAuth();
  const qc = useQueryClient();
  const locations = activeOrg?.locations ?? [];
  const tz = locations.length === 1 ? locationTimeZone(locations[0]) : browserTimeZone();
  const my = useMyWeek(activeOrg?.id ?? "", locations, tz);
  if (!activeOrg) return null;

  const date = my.now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: tz });
  const nameOf = (id: string) => locations.find((l) => l.id === id)?.name;
  const card = (s: (typeof my.todays)[number], variant?: "featured") => (
    <ShiftCard
      key={s.id}
      shift={s}
      tz={my.tzOf(s)}
      locationName={nameOf(s.locationId)}
      now={my.now}
      variant={variant}
      actions={myShiftActions(activeOrg.id, s, my.tzOf(s), my.now)}
    />
  );

  return (
    <Screen onRefresh={() => qc.invalidateQueries()}>
      <Greeting firstName={profile?.firstName} date={date} organization={activeOrg.name} />
      <AvailabilityNudge />
      <SwapRequestsPrompt orgId={activeOrg.id} />
      <ErrorText message={my.error ? apiErrorMessage(my.error, "Couldn't load your shifts.") : null} />

      {my.isLoading ? (
        <Loading />
      ) : (
        <>
          {my.todays.length ? <View style={{ gap: 8 }}>{my.todays.map((s) => card(s, "featured"))}</View> : <NoShiftToday />}

          <SectionTitle title="This week" />
          <WeekSummary {...my.week} />

          <SectionTitle title="Upcoming shifts" right={<TextAction label="View all" onPress={() => router.navigate("/schedule")} />} />
          {my.upcoming.length === 0 ? (
            <Card>
              <Text variant="small" color="tx2">Nothing else scheduled in the next two weeks. New shifts show up here once a manager publishes them.</Text>
            </Card>
          ) : (
            <View style={{ gap: 8 }}>{my.upcoming.slice(0, UPCOMING_SHOWN).map((s) => card(s))}</View>
          )}
        </>
      )}

      <SectionTitle title="My locations" />
      <LocationList locations={locations} />
    </Screen>
  );
}
