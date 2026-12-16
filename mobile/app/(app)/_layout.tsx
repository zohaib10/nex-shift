import { Stack } from "expo-router";
import { OrgProvider } from "@/context/OrgContext";
import { PushNotifications } from "@/features/notifications/components/PushNotifications";
import { useColors } from "@/theme/useColors";
import { fontFor } from "@/theme/fonts";

/**
 * Signed in: the tabs, plus full-screen pages above them: setting up an
 * organization, and managing its locations, team and positions. Push
 * notifications register and open their screens from here.
 */
export default function AppLayout() {
  const c = useColors();
  return (
    <OrgProvider>
      <PushNotifications />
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
        <Stack.Screen name="locations" options={{ title: "Locations" }} />
        <Stack.Screen name="team" options={{ title: "Team" }} />
        <Stack.Screen name="positions" options={{ title: "Positions" }} />
      </Stack>
    </OrgProvider>
  );
}
