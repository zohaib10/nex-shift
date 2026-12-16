import { View, type ColorValue } from "react-native";
import { Tabs } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { useOrg } from "@/context/OrgContext";
import { useShiftRequests } from "@/features/requests/hooks/useShiftRequests";
import { useAuth } from "@/context/AuthContext";
import { managedLocations } from "@/lib/roles";
import { LocationSwitcher } from "@/features/dashboard/components/LocationSwitcher";
import { useColors } from "@/theme/useColors";
import { fontFor } from "@/theme/fonts";


type IconName = React.ComponentProps<typeof Feather>["name"];
const icon = (name: IconName) =>
  function TabIcon({ color, size }: { color: ColorValue; size: number }) {
    // The tab bar passes our tint colours (strings); other ColorValue forms never reach here.
    return <Feather name={name} size={size - 3} color={typeof color === "string" ? color : undefined} />;
  };

/** Home, Schedule, Requests, Availability, Me. The header's right side switches location for managers. */
export default function AppTabs() {
  const c = useColors();
  const { activeOrg } = useOrg();
  const { profile } = useAuth();
  const { data: requests = [] } = useShiftRequests(activeOrg?.id ?? null);
  const managed = new Set(managedLocations(activeOrg).map((l) => l.id));
  // Waiting on this person: swaps they're asked into, and requests at locations they manage.
  const waiting = requests.filter(
    (r) => (r.status === "awaiting_coworker" && r.targetUser?.id === profile?.id) || (r.status === "pending" && managed.has(r.locationId))
  ).length;

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: c.acc,
        tabBarInactiveTintColor: c.tx3,
        tabBarStyle: { backgroundColor: c.surf, borderTopColor: c.brd },
        headerStyle: { backgroundColor: c.surf },
        headerShadowVisible: false,
        headerTitleStyle: { color: c.tx, fontFamily: fontFor("600") },
        tabBarLabelStyle: { fontFamily: fontFor("500"), fontSize: 11 },
        // Location, for people at several. The theme is chosen under Me.
        headerRight: () => (
          <View style={{ marginRight: 14 }}>
            <LocationSwitcher />
          </View>
        ),
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Home", tabBarIcon: icon("home") }} />
      <Tabs.Screen name="schedule" options={{ title: "Schedule", tabBarIcon: icon("calendar") }} />
      <Tabs.Screen
        name="requests"
        options={{ title: "Requests", tabBarIcon: icon("repeat"), tabBarBadge: waiting || undefined, tabBarBadgeStyle: { backgroundColor: c.amber, color: c.onAcc, fontFamily: fontFor("600") } }}
      />
      <Tabs.Screen name="availability" options={{ title: "Availability", tabBarIcon: icon("clock") }} />
      {/* Me is about the person and their organization, not a location: no switcher. */}
      <Tabs.Screen name="me" options={{ title: "Me", tabBarIcon: icon("user"), headerRight: () => null }} />
    </Tabs>
  );
}
