"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { SlidePanel } from "@/components/ui/SlidePanel";
import { logout } from "@/lib/session";
import { accountErrorMessage, apiErrorCode, useDeleteAccount, useDeletionPreview } from "../hooks/useAccount";
import { ConfirmTextField } from "./ConfirmTextField";
import { PanelActions } from "./PanelActions";
import { ReauthPrompt } from "./ReauthPrompt";

const RETURN_TO = "/dashboard/settings?delete=1";

/**
 * Delete your account: what happens, anything blocking it (organizations
 * you own, a stale sign-in, Apple), type DELETE, confirm. On success the
 * session is cleared here and they land on the login page; other devices are
 * refused by the backend from that moment.
 */
export function DeleteAccountPanel({ open, onClose, email }: { open: boolean; onClose: () => void; email: string }) {
  const router = useRouter();
  const qc = useQueryClient();
  const preview = useDeletionPreview(open);
  const remove = useDeleteAccount();
  const [typed, setTyped] = React.useState("");
  const [needsReauth, setNeedsReauth] = React.useState(false);

  function close() {
    if (remove.isPending) return;
    setTyped("");
    setNeedsReauth(false);
    remove.reset();
    onClose();
  }

  const p = preview.data;
  const owned = p?.ownedOrganizations ?? [];
  const reauth = needsReauth || !!p?.reauthRequired;
  const appleBlocked = !!p?.apple.reauthRequired;
  const blocked = owned.length > 0 || reauth || appleBlocked;

  function submit() {
    if (blocked || typed !== "DELETE" || remove.isPending) return;
    remove.mutate(undefined, {
      onSuccess: async () => {
        await logout({ local: true });
        qc.clear();
        router.replace("/login");
      },
      onError: (err) => {
        const code = apiErrorCode(err);
        if (code === "REAUTH_REQUIRED") setNeedsReauth(true);
        if (code === "OWNS_ORGANIZATIONS" || code === "APPLE_REAUTH_REQUIRED") void preview.refetch();
      },
    });
  }

  const errorCode = apiErrorCode(remove.error);
  // These are shown by their own sections, not as an error line.
  const showError = remove.error && !["REAUTH_REQUIRED", "OWNS_ORGANIZATIONS"].includes(errorCode ?? "");

  return (
    <SlidePanel open={open} onClose={close} title="Delete account">
      <div className="flex-1 overflow-y-auto p-[18px] space-y-[16px]">
        {preview.isLoading ? (
          <div className="flex justify-center py-[30px]"><Loader2 className="w-[18px] h-[18px] animate-spin text-acc" /></div>
        ) : preview.error ? (
          <p className="text-[0.8rem] text-red-500">{accountErrorMessage(preview.error, "Couldn't load your account details. Try again.")}</p>
        ) : p ? (
          <>
            <div className="rounded-[10px] bg-red-500/10 border border-red-500/30 p-[12px]">
              <div className="text-[0.84rem] font-[600] text-red-500">This permanently deletes {email}</div>
              <div className="text-[0.75rem] text-tx2 mt-[3px]">It can&apos;t be undone, and NexShift support can&apos;t restore it.</div>
            </div>

            <div>
              <div className="text-[0.78rem] font-[600] text-tx mb-[6px]">What happens</div>
              <ul className="text-[0.75rem] text-tx2 space-y-[5px] list-disc pl-[18px]">
                <li>Your name, email, phone number, availability and preferences are deleted.</li>
                <li>
                  {p.memberships > 0
                    ? `You're removed from ${p.memberships === 1 ? "your organization" : `all ${p.memberships} of your organizations`}.`
                    : "You aren't in any organization."}
                </li>
                <li>Your upcoming shifts become open shifts, and your managers are emailed to find cover. Open requests and swaps are cancelled.</li>
                <li>Past shifts and requests stay in your organizations&apos; records, shown as &ldquo;Deleted User&rdquo;.</li>
                {p.apple.linked && <li>NexShift is disconnected from your Apple ID.</li>}
                <li>You&apos;re signed out everywhere. You can sign up again later with the same email, as a new account.</li>
              </ul>
            </div>

            {owned.length > 0 && (
              <div className="rounded-[10px] border border-amber-500/40 bg-amber-500/10 p-[12px] space-y-[6px]">
                <div className="text-[0.8rem] font-[600] text-tx">First, hand over or delete what you own</div>
                <p className="text-[0.75rem] text-tx2">
                  Every organization needs an owner. Transfer {owned.length === 1 ? "it" : "each one"} to an admin, or delete it, in the organization&apos;s danger zone on this page{owned.length > 1 ? " (switch organization in the sidebar to reach each one)" : ""}.
                </p>
                <ul className="text-[0.75rem] text-tx space-y-[3px]">
                  {owned.map((o) => (
                    <li key={o.id}>
                      <strong className="font-[600]">{o.name}</strong>
                      <span className="text-tx2">
                        {o.eligibleNewOwners.length
                          ? ` · can go to ${o.eligibleNewOwners.map((a) => a.name).join(", ")}`
                          : " · no admins yet: make someone an admin on Team first, or delete it"}
                      </span>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={close}
                  className="text-[0.75rem] font-[600] text-acc bg-transparent border-none p-0 cursor-pointer"
                >
                  Close and go to the organization&apos;s danger zone ↓
                </button>
              </div>
            )}

            {appleBlocked && (
              <div className="rounded-[10px] border border-brd2 bg-bg p-[12px] text-[0.75rem] text-tx2">
                Your account uses Sign in with Apple. To disconnect it from your Apple ID, open the NexShift iPhone app, sign in with Apple, and delete your account from Me.
              </div>
            )}

            {owned.length === 0 && !appleBlocked && reauth && (
              <ReauthPrompt
                providers={p.providers}
                returnTo={RETURN_TO}
                onConfirmed={() => {
                  setNeedsReauth(false);
                  remove.reset();
                  void preview.refetch();
                }}
              />
            )}

            {!blocked && <ConfirmTextField expected="DELETE" value={typed} onChange={setTyped} disabled={remove.isPending} />}

            {showError && (
              <p className="text-[0.78rem] text-red-500">{accountErrorMessage(remove.error, "Couldn't delete your account. Try again.")}</p>
            )}
          </>
        ) : null}
      </div>
      <PanelActions
        confirmLabel="Delete account"
        onCancel={close}
        onConfirm={submit}
        canConfirm={!!p && !blocked && typed === "DELETE"}
        pending={remove.isPending}
      />
    </SlidePanel>
  );
}
