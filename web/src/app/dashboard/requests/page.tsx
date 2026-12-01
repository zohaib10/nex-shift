"use client";

import { PageLoader } from "@/components/PageLoader";
import { useOrg } from "@/context/OrgContext";
import { Topbar } from "@/features/dashboard/components/Topbar";
import { NoAccess } from "@/features/dashboard/components/NoAccess";
import { RequestsView } from "@/features/requests/components/RequestsView";

export default function RequestsPage() {
  const { activeOrg, isLoading } = useOrg();
  if (isLoading) return <PageLoader />;
  return (
    <>
      <Topbar title="Requests" subtitle={activeOrg?.name} />
      <div className="flex-1 overflow-y-auto p-[14px] md:p-[22px]">
        {activeOrg ? <RequestsView /> : <NoAccess title="No organization yet" hint="Create or join an organization to make requests." />}
      </div>
    </>
  );
}
