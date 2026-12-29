import { useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useOrg } from "@/context/OrgContext";

/**
 * After Nia creates an organization, or after accepting an invitation on
 * the web: reload the org list and select the new one (web:
 * useSwitchToNewOrganization). The conversation it was made in keeps its
 * scope; the new scope starts a new one.
 */
export function useSwitchToNewOrganization() {
  const qc = useQueryClient();
  const { setActiveOrgId } = useOrg();
  return useCallback(
    async (orgId?: string) => {
      await qc.invalidateQueries({ queryKey: ["orgs"] });
      if (orgId) setActiveOrgId(orgId);
    },
    [qc, setActiveOrgId],
  );
}
