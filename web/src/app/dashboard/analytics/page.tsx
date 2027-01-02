"use client";

import { PageLoader } from "@/components/PageLoader";
import { useOrg } from "@/context/OrgContext";
import { Topbar } from "@/features/dashboard/components/Topbar";
import { AnalyticsView } from "@/features/workforce/components/AnalyticsView";

export default function AnalyticsPage() {
  const { isLoading } = useOrg();
  if (isLoading) return <PageLoader />;

  return (
    <>
      <Topbar title="Analytics" subtitle="Understand your workforce performance" />
      <div className="flex-1 overflow-y-auto p-[14px] md:p-[22px] pb-[96px]">
        <AnalyticsView />
      </div>
    </>
  );
}
