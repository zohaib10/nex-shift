"use client";

import { PageLoader } from "@/components/PageLoader";
import { useOrg } from "@/context/OrgContext";
import { isOrgAdmin } from "@/lib/roles";
import { Topbar } from "@/features/dashboard/components/Topbar";
import { NoAccess } from "@/features/dashboard/components/NoAccess";
import { LocationsView } from "@/features/locations/components/LocationsView";

export default function LocationsPage() {
  const { activeOrg, isLoading } = useOrg();
  if (isLoading) return <PageLoader />;

  return (
    <>
      <Topbar title="Locations" subtitle={activeOrg?.name} />
      <div className="flex-1 overflow-y-auto p-[14px] md:p-[22px]">
        {activeOrg && isOrgAdmin(activeOrg.role) ? (
          <LocationsView org={activeOrg} />
        ) : (
          <NoAccess title="Only admins can manage locations" hint="Ask an admin if a location's details need to change." />
        )}
      </div>
    </>
  );
}
