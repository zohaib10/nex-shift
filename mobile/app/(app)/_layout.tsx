import { Stack } from "expo-router";
import { OrgProvider } from "@/context/OrgContext";
import { PushNotifications } from "@/features/notifications/components/PushNotifications";
import { ActivityTracker } from "@/features/analytics/components/ActivityTracker";
import { Assistant } from "@/features/assistant/components/Assistant";
import { useColors } from "@/theme/useColors";
import { fontFor } from "@/theme/fonts";

/**
 * Signed in: the tabs, plus full-screen pages above them, opened from Me:
 * setting up an organization, its settings, locations and team (members,
 * invitations, positions), and the person's own settings. Each has a back
 * button. Push notifications register and open their screens from here, and
 * the assistant's robot stays docked above them all.
 */
export default function AppLayout() {
  const c = useColors();
  return (
    <OrgProvider>
      <PushNotifications />
      <ActivityTracker />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: c.surf },
          headerShadowVisible: false,
          headerTintColor: c.acc,
          headerTitleStyle: { color: c.tx, fontFamily: fontFor("600") },
          headerBackButtonDisplayMode: "minimal",
          contentStyle: { backgroundColor: c.bg },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="onboarding" options={{ title: "Set up your organization", presentation: "modal" }} />
        <Stack.Screen name="settings/organization" options={{ title: "Organization settings" }} />
        <Stack.Screen name="locations/index" options={{ title: "Locations" }} />
        <Stack.Screen name="locations/[id]" options={{ title: "Location details" }} />
        <Stack.Screen name="team/index" options={{ title: "Team" }} />
        <Stack.Screen name="team/members" options={{ title: "Team members" }} />
        <Stack.Screen name="team/invitations" options={{ title: "Invitations" }} />
        <Stack.Screen name="team/positions" options={{ title: "Positions" }} />
        <Stack.Screen name="settings/personal" options={{ title: "Personal information" }} />
        <Stack.Screen name="settings/account" options={{ title: "Account and security" }} />
        <Stack.Screen name="settings/notifications" options={{ title: "Notifications" }} />
      </Stack>
      {/* Above every tab and page: the docked robot and its chat. */}
      <Assistant />
    </OrgProvider>
  );
}
