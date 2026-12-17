import * as React from "react";
import { View } from "react-native";
import Constants from "expo-constants";
import { router } from "expo-router";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { MenuCard } from "@/components/ui/MenuCard";
import { MenuRow } from "@/components/ui/MenuRow";
import { Screen } from "@/components/ui/Screen";
import { Segmented } from "@/components/ui/Segmented";
import { SectionTitle } from "@/components/ui/States";
import { Text } from "@/components/ui/Text";
import { useTheme, type ThemeMode } from "@/theme/ThemeContext";
import { track } from "@/lib/analytics";
import { ManagementMenu } from "./ManagementMenu";
import { OrgSwitcherCard } from "./OrgSwitcherCard";
import { ProfileAvatar } from "./ProfileAvatar";

/**
 * Me: who you are, the theme, which organization you're looking at, then
 * menus to the pages for managing it and your own settings, and signing out.
 */
export function MeView() {
  const { profile, signOut } = useAuth();
  const { mode, setMode } = useTheme();
  const [signingOut, setSigningOut] = React.useState(false);
  const name = profile ? `${profile.firstName} ${profile.lastName}`.trim() : "";

  async function onSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut();
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <Screen>
      <Card style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <ProfileAvatar />
        <View style={{ flex: 1 }}>
          <Text variant="heading" numberOfLines={1}>{name || profile?.email}</Text>
          <Text variant="small" color="tx2" numberOfLines={1}>{profile?.email}</Text>
        </View>
      </Card>

      <View style={{ gap: 6 }}>
        <Text variant="small" color="tx2" weight="500">Appearance</Text>
        <Segmented<ThemeMode>
          options={[{ value: "dark", label: "Dark" }, { value: "light", label: "Light" }, { value: "system", label: "System" }]}
          value={mode}
          onChange={(m) => {
            setMode(m);
            track("THEME_CHANGED", { metadata: { theme: m } });
          }}
        />
      </View>

      <OrgSwitcherCard />
      <ManagementMenu />

      <SectionTitle title="Personal settings" />
      <MenuCard>
        <MenuRow icon="user" label="Personal information" onPress={() => router.push("/settings/personal")} />
        <MenuRow icon="shield" label="Account and security" onPress={() => router.push("/settings/account")} />
        <MenuRow icon="bell" label="Notifications" onPress={() => router.push("/settings/notifications")} />
      </MenuCard>

      <Button variant="danger" label={signingOut ? "Signing out…" : "Sign out"} icon="log-out" onPress={onSignOut} loading={signingOut} style={{ marginTop: 10 }} />
      <Text variant="caption" color="tx3" style={{ textAlign: "center" }}>NexShift · Version {Constants.expoConfig?.version ?? "unknown"}</Text>
    </Screen>
  );
}
