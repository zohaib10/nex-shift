import * as React from "react";
import { Linking, View } from "react-native";
import Constants from "expo-constants";
import { useAuth } from "@/context/AuthContext";
import { useOrg } from "@/context/OrgContext";
import { WEB_URL } from "@/lib/env";
import { ORG_ROLE_LABEL, dashboardKind } from "@/lib/roles";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Field } from "@/components/ui/Field";
import { OptionPicker } from "@/components/ui/OptionPicker";
import { Screen } from "@/components/ui/Screen";
import { SectionTitle } from "@/components/ui/States";
import { Text } from "@/components/ui/Text";
import { useColors } from "@/theme/useColors";
import { useTheme, type ThemeMode } from "@/theme/ThemeContext";
import { Segmented } from "@/components/ui/Segmented";
import { LocationList } from "@/features/dashboard/components/LocationList";
import { DeleteAccountSheet } from "./DeleteAccountSheet";

/** Who you're signed in as, which organization you're looking at, sign out, and deleting the account. */
export function MeView() {
  const c = useColors();
  const { profile, signOut } = useAuth();
  const { orgs, activeOrg, setActiveOrgId } = useOrg();
  const { mode, setMode } = useTheme();
  const name = profile ? `${profile.firstName} ${profile.lastName}`.trim() : "";
  const initials = name.split(" ").map((p) => p[0]).join("").slice(0, 2).toUpperCase();
  const managesSomething = activeOrg && dashboardKind(activeOrg) !== "staff";
  const [deleting, setDeleting] = React.useState(false);

  return (
    <Screen>
      <Card style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: c.accBg, alignItems: "center", justifyContent: "center" }}>
          <Text variant="heading" color="acc">{initials || "?"}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text variant="heading">{name}</Text>
          <Text variant="small" color="tx2">{profile?.email}</Text>
        </View>
      </Card>

      <Field label="Appearance" hint={mode === "system" ? "Follows your phone's setting." : null}>
        <Segmented<ThemeMode>
          options={[{ value: "dark", label: "Dark" }, { value: "light", label: "Light" }, { value: "system", label: "System" }]}
          value={mode}
          onChange={setMode}
        />
      </Field>

      {orgs.length > 1 && activeOrg && (
        <Field label="Organization">
          <OptionPicker
            title="Organization"
            value={activeOrg.id}
            onChange={setActiveOrgId}
            options={orgs.map((o) => ({ value: o.id, label: o.name, detail: ORG_ROLE_LABEL[o.role] }))}
          />
        </Field>
      )}
      {activeOrg && (
        <>
          <SectionTitle title={activeOrg.name} hint={`${ORG_ROLE_LABEL[activeOrg.role]} · your locations`} />
          <LocationList locations={activeOrg.locations} />
        </>
      )}

      {managesSomething && (
        <Card style={{ gap: 8 }}>
          <Text weight="600">Team, locations and settings</Text>
          <Text variant="small" color="tx2">Inviting people, positions, opening hours and organization settings are on the web.</Text>
          <Button size="sm" variant="secondary" icon="external-link" label="Open NexShift on the web" onPress={() => Linking.openURL(`${WEB_URL}/dashboard`)} style={{ alignSelf: "flex-start" }} />
        </Card>
      )}

      <Button variant="danger" label="Sign out" icon="log-out" onPress={() => signOut()} />

      <SectionTitle title="Danger zone" hint="Permanent actions on your account" />
      <Card style={{ gap: 8, borderColor: c.red }}>
        <Text weight="600">Delete account</Text>
        <Text variant="small" color="tx2">Permanently delete your account and personal data. Organizations you own must be transferred or deleted first.</Text>
        <Button size="sm" variant="danger" icon="trash-2" label="Delete account" onPress={() => setDeleting(true)} style={{ alignSelf: "flex-start" }} />
      </Card>
      <DeleteAccountSheet visible={deleting} onClose={() => setDeleting(false)} />
      <Text variant="caption" color="tx3" style={{ textAlign: "center" }}>NexShift {Constants.expoConfig?.version}</Text>
    </Screen>
  );
}
