import * as React from "react";
import { ActivityIndicator, View } from "react-native";
import Constants from "expo-constants";
import { router } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { useAuth } from "@/context/AuthContext";
import { Card } from "@/components/ui/Card";
import { MenuCard } from "@/components/ui/MenuCard";
import { MenuRow } from "@/components/ui/MenuRow";
import { Screen } from "@/components/ui/Screen";
import { SectionTitle } from "@/components/ui/States";
import { Text } from "@/components/ui/Text";
import { useColors } from "@/theme/useColors";
import { AppearanceRow } from "./AppearanceRow";
import { ManagementMenu } from "./ManagementMenu";
import { OrgSwitcherCard } from "./OrgSwitcherCard";
import { ProfileAvatar } from "./ProfileAvatar";

/**
 * Me: who you are, which organization you're looking at, menus to the pages
 * for managing it and your own settings (appearance included), then a quiet
 * sign-out and the version.
 */
export function MeView() {
  const c = useColors();
  const { profile, signOut } = useAuth();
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
      <Card style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 }}>
        <ProfileAvatar size={44} />
        <View style={{ flex: 1 }}>
          <Text variant="heading" numberOfLines={1}>{name || profile?.email}</Text>
          <Text variant="small" color="tx2" numberOfLines={1}>{profile?.email}</Text>
        </View>
      </Card>

      <OrgSwitcherCard />
      <ManagementMenu />

      <SectionTitle title="Personal settings" />
      <MenuCard>
        <MenuRow icon="user" label="Personal information" onPress={() => router.push("/settings/personal")} />
        <MenuRow icon="shield" label="Account and security" onPress={() => router.push("/settings/account")} />
        <MenuRow icon="bell" label="Notifications" onPress={() => router.push("/settings/notifications")} />
        <AppearanceRow />
      </MenuCard>

      {/* Signing out is easy to undo, so it doesn't get the red, destructive look. */}
      <MenuCard>
        <MenuRow
          leading={<Feather name="log-out" size={17} color={c.tx2} />}
          label={signingOut ? "Signing out…" : "Sign out"}
          onPress={onSignOut}
          disabled={signingOut}
          right={signingOut ? <ActivityIndicator color={c.tx3} /> : <View />}
        />
      </MenuCard>

      <Text variant="caption" color="tx3" style={{ textAlign: "center", marginTop: 4 }}>NexShift · Version {Constants.expoConfig?.version ?? "unknown"}</Text>
    </Screen>
  );
}
