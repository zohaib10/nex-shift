"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { cachedProfile } from "@/lib/session";
import { useMe } from "@/features/settings/hooks/usePreferences";
import { DangerAction } from "./DangerAction";
import { DangerZone } from "./DangerZone";
import { DeleteAccountPanel } from "./DeleteAccountPanel";

/** Settings → delete your account. Shown to everyone, including people with no organization. */
export function AccountDangerZone() {
  const router = useRouter();
  const params = useSearchParams();
  const { data: me } = useMe();
  // ?delete=1 reopens the panel after confirming with Google (a full-page redirect).
  const [deleting, setDeleting] = React.useState(params.get("delete") === "1");

  function close() {
    setDeleting(false);
    if (params.get("delete")) router.replace("/dashboard/settings");
  }

  return (
    <>
      <DangerZone hint="Permanent actions on your account.">
        <DangerAction
          label="Delete account"
          description="Permanently delete your account and personal data. Organizations you own must be transferred or deleted first."
          action="Delete account"
          onClick={() => setDeleting(true)}
          disabled={!me}
        />
      </DangerZone>
      <DeleteAccountPanel open={deleting} onClose={close} email={cachedProfile().email ?? ""} />
    </>
  );
}
