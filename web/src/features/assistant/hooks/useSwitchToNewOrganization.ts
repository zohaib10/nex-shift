import { useCallback } from "react";
import api from "@/lib/api";
import { useOrg, type UserOrg } from "@/context/OrgContext";

/**
 * After Nia creates an organization: load it through the normal org list
 * and make it the selected one (OrgContext.addOrg), as onboarding does. The
 * conversation it was made in keeps its scope; the new scope starts a new one.
 */
export function useSwitchToNewOrganization() {
  const { orgs, addOrg, setActiveOrgId } = useOrg();
  return useCallback(
    async (orgId: string) => {
      if (orgs.some((o) => o.id === orgId)) return setActiveOrgId(orgId);
      const mine = (await api.get<UserOrg[]>("/organizations/mine")).data;
      const org = mine.find((o) => o.id === orgId);
      if (org) addOrg(org);
    },
    [orgs, addOrg, setActiveOrgId],
  );
}
