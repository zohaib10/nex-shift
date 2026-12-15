"use client";

import * as React from "react";
import { Loader2 } from "lucide-react";
import { SlidePanel } from "@/components/ui/SlidePanel";
import { useOrg } from "@/context/OrgContext";
import { useTeam } from "@/features/team/hooks/useTeam";
import { accountErrorMessage, apiErrorCode, useTransferOwnership } from "../hooks/useAccount";
import { PanelActions } from "./PanelActions";
import { ReauthPrompt } from "./ReauthPrompt";

/**
 * Hand the organization to an admin. They become the owner; you stay on as
 * an admin. Ownership can only go to an admin, and needs a recent sign-in
 * (asked for up front when the preview says so, or when the server does).
 */
export function TransferOwnershipPanel({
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
  const { setOrgRole } = useOrg();
  const team = useTeam(open ? org.id : null);
  const transfer = useTransferOwnership(org.id);
  const [userId, setUserId] = React.useState<string | null>(null);
  const [needsReauth, setNeedsReauth] = React.useState(false);
  const reauth = needsReauth || reauthRequired;
  const admins = (team.data ?? []).filter((m) => m.role === "admin");

  function close() {
    if (transfer.isPending) return;
    setUserId(null);
    setNeedsReauth(false);
    transfer.reset();
    onClose();
  }

  function submit() {
    if (!userId || reauth || transfer.isPending) return;
    transfer.mutate(
      { userId },
      {
        onSuccess: () => {
          setOrgRole(org.id, "admin"); // you stay on as an admin
          close();
        },
        onError: (err) => {
          if (apiErrorCode(err) === "REAUTH_REQUIRED") setNeedsReauth(true);
        },
      },
    );
  }

  return (
    <SlidePanel open={open} onClose={close} title="Transfer ownership">
      <div className="flex-1 overflow-y-auto p-[18px] space-y-[14px]">
        <p className="text-[0.78rem] text-tx2">
          The new owner of <strong className="text-tx font-[600]">{org.name}</strong> gets full control, including deleting it. You&apos;ll stay on as an admin.
        </p>
        {team.isLoading ? (
          <div className="flex justify-center py-[24px]"><Loader2 className="w-[16px] h-[16px] animate-spin text-acc" /></div>
        ) : admins.length === 0 ? (
          <p className="text-[0.78rem] text-tx2 rounded-[10px] border border-brd2 bg-bg p-[12px]">
            Ownership can only go to an admin, and this organization has none. Make someone an admin on the Team page first.
          </p>
        ) : (
          <div role="radiogroup" aria-label="New owner" className="space-y-[6px]">
            {admins.map((a) => {
              const name = `${a.firstName} ${a.lastName}`.trim() || a.email;
              const selected = userId === a.userId;
              return (
                <button
                  key={a.userId}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setUserId(a.userId)}
                  disabled={transfer.isPending}
                  className={`w-full text-left p-[10px_12px] rounded-[10px] border cursor-pointer transition-colors ${selected ? "border-acc bg-acc/10" : "border-brd2 bg-transparent hover:bg-surf2"}`}
                >
                  <div className="text-[0.82rem] font-[600] text-tx">{name}</div>
                  <div className="text-[0.72rem] text-tx2">{a.email}</div>
                </button>
              );
            })}
          </div>
        )}
        {admins.length > 0 && reauth && (
          <ReauthPrompt
            providers={providers}
            returnTo="/dashboard/settings?org=transfer"
            onBeforeRedirect={onBeforeRedirect}
            onConfirmed={() => {
              setNeedsReauth(false);
              transfer.reset();
              onReauthed();
            }}
          />
        )}
        {transfer.error && apiErrorCode(transfer.error) !== "REAUTH_REQUIRED" && (
          <p className="text-[0.78rem] text-red-500">{accountErrorMessage(transfer.error, "Couldn't transfer ownership. Try again.")}</p>
        )}
      </div>
      <PanelActions
        confirmLabel="Transfer ownership"
        onCancel={close}
        onConfirm={submit}
        canConfirm={!!userId && !reauth}
        pending={transfer.isPending}
      />
    </SlidePanel>
  );
}
