"use client";

import { Suspense } from "react";
import { useOrg } from "@/context/OrgContext";
import { dashboardKind } from "@/lib/roles";
import { Topbar } from "@/features/dashboard/components/Topbar";
import { NoAccess } from "@/features/dashboard/components/NoAccess";
import { FullPageSpinner } from "@/components/FullPageSpinner";
import { DashboardSettings } from "@/features/settings/components/DashboardSettings";
import { OrganizationDangerZone } from "@/features/account/components/OrganizationDangerZone";

export default function SettingsPage() {
  const { activeOrg } = useOrg();

  return (
    <>
      <Topbar title="Settings" />
      <div className="flex-1 overflow-y-auto p-[14px] md:p-[22px] space-y-[16px]">
        {dashboardKind(activeOrg) !== "staff" ? (
          <>
            <DashboardSettings />
            <Suspense fallback={<FullPageSpinner />}>
              <OrganizationDangerZone />
            </Suspense>
          </>
        ) : (
          <NoAccess title="Nothing to set up yet" hint="Set when you can work on the Availability page." />
        )}
      </div>
    </>
  );
}
