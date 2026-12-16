import { router } from "expo-router";
import { useOrg } from "@/context/OrgContext";
import { isOrgAdmin, managedLocations } from "@/lib/roles";
import { MenuCard } from "@/components/ui/MenuCard";
import { MenuRow } from "@/components/ui/MenuRow";
import { SectionTitle } from "@/components/ui/States";

/**
 * Me → Management, for the active organization: settings and locations for
 * owners and admins, the team for anyone who manages a location. Staff see
 * nothing here. The backend checks each action again.
 */
export function ManagementMenu() {
  const { activeOrg } = useOrg();
  const admin = isOrgAdmin(activeOrg?.role);
  const manages = managedLocations(activeOrg).length > 0;
  if (!activeOrg || (!admin && !manages)) return null;
  return (
    <>
      <SectionTitle title="Management" />
      <MenuCard>
        {admin && <MenuRow icon="briefcase" label="Organization settings" onPress={() => router.push("/settings/organization")} />}
        {admin && <MenuRow icon="map-pin" label="Locations" onPress={() => router.push("/locations")} />}
        {manages && <MenuRow icon="users" label="Team" onPress={() => router.push("/team")} />}
      </MenuCard>
    </>
  );
}
