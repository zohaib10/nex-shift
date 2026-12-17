import * as React from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { useOrg, type UserOrg } from "@/context/OrgContext";
import { canCreateOrg, isOrgAdmin, ORG_ROLE_LABEL } from "@/lib/roles";
import { MenuCard } from "@/components/ui/MenuCard";
import { MenuRow } from "@/components/ui/MenuRow";
import { Screen } from "@/components/ui/Screen";
import { EmptyState, SectionTitle } from "@/components/ui/States";
import { Text } from "@/components/ui/Text";
import { OrganizationInfoSheet } from "./OrganizationInfoSheet";
import { OrganizationOwnerSheet } from "./OrganizationOwnerSheet";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

type OpenSheet = { kind: "info" | "transfer" | "delete"; org: UserOrg };

/**
 * Me → Organization settings, for the active organization (switched on Me,
 * not here). Owners and admins; the Danger zone is the owner's only, and the
 * backend checks every action again.
 */
export function OrganizationSettingsView() {
  const { orgs, activeOrg } = useOrg();
  // Holds the org it opened for: deleting it changes the active org before the sheet finishes.
  const [sheet, setSheet] = React.useState<OpenSheet | null>(null);
  const close = () => setSheet(null);

  const sheets = sheet && (
    sheet.kind === "info" ? (
      <OrganizationInfoSheet org={sheet.org} onClose={close} />
    ) : (
      <OrganizationOwnerSheet org={sheet.org} action={sheet.kind} onClose={close} />
    )
  );

  if (!activeOrg || !isOrgAdmin(activeOrg.role)) {
    return (
      <Screen>
        <EmptyState icon="lock" title="Admins only" hint="Organization owners and admins manage its settings." />
        {sheets}
      </Screen>
    );
  }
  const org = activeOrg;

  return (
    <Screen>
      <View>
        <Text variant="title">{org.name}</Text>
        <Text color="tx2" style={{ marginTop: 2 }}>{ORG_ROLE_LABEL[org.role]} · {plural(org.locations.length, "location")}</Text>
      </View>

      <SectionTitle title="General" />
      <MenuCard>
        <MenuRow icon="briefcase" label="Organization information" hint="Name, industry, phone and website" onPress={() => setSheet({ kind: "info", org })} />
        {canCreateOrg(orgs) && <MenuRow icon="plus-circle" label="Add an organization" hint="Set up another organization" onPress={() => router.push("/onboarding")} />}
      </MenuCard>

      {org.role === "owner" && (
        <>
          <SectionTitle title="Danger zone" />
          <MenuCard>
            <MenuRow icon="user-check" label="Transfer ownership" hint="Hand the organization to an admin" danger onPress={() => setSheet({ kind: "transfer", org })} />
            <MenuRow icon="trash-2" label="Delete organization" hint="Permanently delete it and everything in it" danger onPress={() => setSheet({ kind: "delete", org })} />
          </MenuCard>
        </>
      )}
      {sheets}
    </Screen>
  );
}
