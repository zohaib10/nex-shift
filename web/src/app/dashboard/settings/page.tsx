"use client";

import { Suspense } from "react";
import { useOrg } from "@/context/OrgContext";
import { dashboardKind } from "@/lib/roles";
import { FullPageSpinner } from "@/components/FullPageSpinner";
import { Topbar } from "@/features/dashboard/components/Topbar";
import { AccountSettings } from "@/features/account/components/AccountSettings";
import { PersonalInfoSettings } from "@/features/account/components/PersonalInfoSettings";
import { OrganizationSettings } from "@/features/account/components/OrganizationSettings";
import { AccountDangerZone } from "@/features/account/components/AccountDangerZone";
import { OrganizationDangerZone } from "@/features/account/components/OrganizationDangerZone";
import { DashboardSettings } from "@/features/settings/components/DashboardSettings";

/**
 * Settings, for everyone (people with no organization too): your account
 * and personal information, the organization's details (owners and admins),
 * the dashboard (admins and managers), the organization's danger zone
 * (owners), then deleting your account last, so owners pass the
 * organization steps first.
 */
export default function SettingsPage() {
  const { activeOrg } = useOrg();

  return (
    <>
      <Topbar title="Settings" />
      <div className="flex-1 overflow-y-auto p-[14px] md:p-[22px] space-y-[16px]">
        <AccountSettings />
        <PersonalInfoSettings />
        <OrganizationSettings />
        {dashboardKind(activeOrg) !== "staff" && <DashboardSettings />}
        <Suspense fallback={<FullPageSpinner />}>
          <OrganizationDangerZone />
          <AccountDangerZone />
        </Suspense>
      </div>
    </>
  );
}
