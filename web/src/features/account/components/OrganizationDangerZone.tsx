"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { keepActiveOrgAcrossReload, useOrg } from "@/context/OrgContext";
import { useDeletionPreview } from "../hooks/useAccount";
import { DangerAction } from "./DangerAction";
import { DangerZone } from "./DangerZone";
import { DeleteOrganizationPanel } from "./DeleteOrganizationPanel";
import { TransferOwnershipPanel } from "./TransferOwnershipPanel";

/** Owner only: hand the active organization to an admin, or delete it. */
export function OrganizationDangerZone() {
  const { activeOrg } = useOrg();
  const router = useRouter();
  const params = useSearchParams();
  // ?org=transfer|delete reopens the panel after confirming with Google.
  const reopen = params.get("org");
  const [panel, setPanel] = React.useState<"transfer" | "delete" | null>(
    reopen === "transfer" || reopen === "delete" ? reopen : null,
  );
  // For the sign-in methods and age: both actions need a recent sign-in.
  const preview = useDeletionPreview(panel !== null);
  const reauthProps = {
    providers: preview.data?.providers ?? [],
    reauthRequired: !!preview.data?.reauthRequired,
    onReauthed: () => void preview.refetch(),
    onBeforeRedirect: () => activeOrg && keepActiveOrgAcrossReload(activeOrg.id),
  };
  function closePanel() {
    setPanel(null);
    if (reopen) router.replace("/dashboard/settings");
  }
  if (!activeOrg || activeOrg.role !== "owner") return null;
  const org = { id: activeOrg.id, name: activeOrg.name };

  return (
    <>
      <DangerZone hint={`You own ${activeOrg.name}. Only you can do these.`}>
        <DangerAction
          label="Transfer ownership"
          description="Make one of the organization's admins the owner. You stay on as an admin. Needs a recent sign-in."
          action="Transfer"
          onClick={() => setPanel("transfer")}
        />
        <DangerAction
          label="Delete organization"
          description="Permanently delete this organization, its locations, schedules and history."
          action="Delete"
          onClick={() => setPanel("delete")}
        />
      </DangerZone>
      <TransferOwnershipPanel open={panel === "transfer"} onClose={closePanel} org={org} {...reauthProps} />
      <DeleteOrganizationPanel open={panel === "delete"} onClose={closePanel} org={org} {...reauthProps} />
    </>
  );
}
