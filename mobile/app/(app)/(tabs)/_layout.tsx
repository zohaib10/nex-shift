import { Pressable, StyleSheet, View, type ColorValue } from "react-native";
import { router, Tabs } from "expo-router";
import { NexShiftLogo } from "@/components/NexShiftLogo";
import { ProfileAvatar } from "@/features/account/components/ProfileAvatar";
import { Feather } from "@expo/vector-icons";
import { useOrg } from "@/context/OrgContext";
import { useShiftRequests } from "@/features/requests/hooks/useShiftRequests";
import { useAuth } from "@/context/AuthContext";
import { managedLocations } from "@/lib/roles";
import { reportTabBarHeight } from "@/lib/tab-bar";
import { LocationSwitcher } from "@/features/dashboard/components/LocationSwitcher";
import { useColors } from "@/theme/useColors";
import { fontFor } from "@/theme/fonts";


type IconName = React.ComponentProps<typeof Feather>["name"];
/** A tab's icon; the selected one sits on a tinted pill, so it reads by more than colour. */
const icon = (name: IconName) =>
  function TabIcon({ color, focused }: { color: ColorValue; focused: boolean }) {
    return <TabGlyph name={name} focused={focused} color={typeof color === "string" ? color : undefined} />;
  };

function TabGlyph({ name, focused, color }: { name: IconName; focused: boolean; color?: string }) {
  const c = useColors();
  return (
    <View style={{ width: 48, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: focused ? c.accBg : "transparent" }}>
      {/* The tab bar passes our tint colours (strings); other ColorValue forms never reach here. */}
      <Feather name={name} size={20} color={color} />
    </View>
  );
}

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
        tabBarInactiveTintColor: c.tx2,
        tabBarStyle: { backgroundColor: c.surf, borderTopColor: c.brd, borderTopWidth: 1 },
        tabBarItemStyle: { paddingTop: 4 },
        // Transparent, filling the tab bar: reports its real height so Nia docks above it.
        tabBarBackground: () => (
          <View style={StyleSheet.absoluteFill} pointerEvents="none" onLayout={(e) => reportTabBarHeight(e.nativeEvent.layout.height)} />
        ),
        headerStyle: { backgroundColor: c.surf },
        headerShadowVisible: false,
        headerTitleAlign: "left",
        headerTitleStyle: { color: c.tx, fontFamily: fontFor("600"), fontSize: 17 },
        tabBarLabelStyle: { fontFamily: fontFor("500"), fontSize: 11 },
        // Location, for people at several. The theme is chosen under Me.
        headerRight: () => (
          <View style={{ marginRight: 14 }}>
            <LocationSwitcher />
          </View>
        ),
      }}
    >
      {/* Home's header is the brand and your initials (a way to Me), with the location switcher for managers. */}
      <Tabs.Screen
        name="index"
        options={{
          title: "Home",
          tabBarIcon: icon("home"),
          headerTitle: () => <NexShiftLogo size="sm" />,
          headerRight: () => (
            <View style={{ marginRight: 14, flexDirection: "row", alignItems: "center", gap: 10 }}>
              <LocationSwitcher />
              <Pressable onPress={() => router.navigate("/me")} accessibilityRole="button" accessibilityLabel="Your account" hitSlop={8}>
                <ProfileAvatar size={32} />
              </Pressable>
            </View>
          ),
        }}
      />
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
