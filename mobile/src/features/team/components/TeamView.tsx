import { router } from "expo-router";
import { useOrg } from "@/context/OrgContext";
import { isOrgAdmin, managedLocations } from "@/lib/roles";
import { MenuCard } from "@/components/ui/MenuCard";
import { MenuRow } from "@/components/ui/MenuRow";
import { Screen } from "@/components/ui/Screen";
import { EmptyState } from "@/components/ui/States";
import { Text } from "@/components/ui/Text";

/**
 * Me → Team, for the active organization: team members and positions for
 * owners and admins; invitations for anyone who manages a location (managers
 * invite staff to their locations only).
 */
export function TeamView() {
  const { activeOrg } = useOrg();
  const admin = isOrgAdmin(activeOrg?.role);
  if (!activeOrg || managedLocations(activeOrg).length === 0) {
    return (
      <Screen>
        <EmptyState icon="lock" title="Managers and admins" hint="People who run a location manage its team." />
      </Screen>
    );
  }
  return (
    <Screen>
      <Text variant="title">{activeOrg.name}</Text>
      <MenuCard>
        {admin && <MenuRow icon="users" label="Team members" hint="People, their access, locations and positions" onPress={() => router.push("/team/members")} />}
        <MenuRow icon="mail" label="Invitations" hint={admin ? "Invite people and see pending invites" : "Invite staff to your locations"} onPress={() => router.push("/team/invitations")} />
        {admin && <MenuRow icon="tag" label="Positions" hint="The jobs people are scheduled as" onPress={() => router.push("/team/positions")} />}
      </MenuCard>
    </Screen>
  );
}
