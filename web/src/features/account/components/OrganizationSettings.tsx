"use client";

import { useOrg } from "@/context/OrgContext";
import { isOrgAdmin } from "@/lib/roles";
import { OrganizationForm } from "./OrganizationForm";
import { SettingsSection } from "./SettingsSection";

/** Settings → Organization: the details set at onboarding, for the active organization. Owners and admins only. */
export function OrganizationSettings() {
  const { activeOrg } = useOrg();
  if (!activeOrg || !isOrgAdmin(activeOrg.role)) return null;
  return (
    <SettingsSection title="Organization" subtitle={`${activeOrg.name}'s details`}>
      {/* Re-keyed per organization, so switching starts from its saved values. */}
      <OrganizationForm key={activeOrg.id} org={activeOrg} />
    </SettingsSection>
  );
}
