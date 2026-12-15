"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { SlidePanel } from "@/components/ui/SlidePanel";
import { useOrg } from "@/context/OrgContext";
import { accountErrorMessage, apiErrorCode, useDeleteOrganization } from "../hooks/useAccount";
import { ConfirmTextField } from "./ConfirmTextField";
import { PanelActions } from "./PanelActions";
import { ReauthPrompt } from "./ReauthPrompt";

/**
 * Permanently delete the organization and everything in it. People keep
 * their NexShift accounts. Needs the name typed and a recent sign-in (asked
 * for when the server says so).
 */
export function DeleteOrganizationPanel({
  open,
  onClose,
  org,
  providers,
  reauthRequired,
  onReauthed,
  onBeforeRedirect,
}: {
  open: boolean;
  onClose: () => void;
  org: { id: string; name: string };
  /** The account's sign-in methods, for confirming it's them. */
  providers: string[];
  /** Their last sign-in is too old (from the deletion preview). */
  reauthRequired: boolean;
  onReauthed: () => void;
  /** Before confirming with Google leaves the page. */
  onBeforeRedirect: () => void;
}) {
  const router = useRouter();
  const qc = useQueryClient();
  const { removeOrg } = useOrg();
  const remove = useDeleteOrganization(org.id);
  const [typed, setTyped] = React.useState("");
  const [needsReauth, setNeedsReauth] = React.useState(false);
  const reauth = needsReauth || reauthRequired;

  function close() {
    if (remove.isPending) return;
    setTyped("");
    setNeedsReauth(false);
    remove.reset();
    onClose();
  }

  function submit() {
    if (typed !== org.name || reauth || remove.isPending) return;
    remove.mutate(
      { confirmName: typed },
      {
        onSuccess: () => {
          // Its cached data (team, schedule…) is gone; switch to another org, or none.
          qc.clear();
          removeOrg(org.id);
          router.push("/dashboard");
        },
        onError: (err) => {
          if (apiErrorCode(err) === "REAUTH_REQUIRED") setNeedsReauth(true);
        },
      },
    );
  }

  return (
    <SlidePanel open={open} onClose={close} title="Delete organization">
      <div className="flex-1 overflow-y-auto p-[18px] space-y-[16px]">
        <div className="rounded-[10px] bg-red-500/10 border border-red-500/30 p-[12px]">
          <div className="text-[0.84rem] font-[600] text-red-500">This permanently deletes {org.name}</div>
          <div className="text-[0.75rem] text-tx2 mt-[3px]">It can&apos;t be undone.</div>
        </div>
        <ul className="text-[0.75rem] text-tx2 space-y-[5px] list-disc pl-[18px]">
          <li>Every location, shift, schedule, request, position and invite in it is deleted, past and future.</li>
          <li>Everyone loses access to it. Their NexShift accounts, including yours, stay.</li>
          <li>To keep it running without you, transfer ownership instead.</li>
        </ul>
        {reauth && (
          <ReauthPrompt
            providers={providers}
            returnTo="/dashboard/settings?org=delete"
            onBeforeRedirect={onBeforeRedirect}
            onConfirmed={() => {
              setNeedsReauth(false);
              remove.reset();
              onReauthed();
            }}
          />
        )}
        {!reauth && <ConfirmTextField expected={org.name} value={typed} onChange={setTyped} disabled={remove.isPending} />}
        {remove.error && apiErrorCode(remove.error) !== "REAUTH_REQUIRED" && (
          <p className="text-[0.78rem] text-red-500">{accountErrorMessage(remove.error, "Couldn't delete the organization. Try again.")}</p>
        )}
      </div>
      <PanelActions
        confirmLabel="Delete organization"
        onCancel={close}
        onConfirm={submit}
        canConfirm={typed === org.name && !reauth}
        pending={remove.isPending}
      />
    </SlidePanel>
  );
}
