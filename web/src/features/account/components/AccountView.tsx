"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { LogOut } from "lucide-react";
import { cachedProfile, logout } from "@/lib/session";
import { useMe } from "@/features/settings/hooks/usePreferences";
import { DangerAction } from "./DangerAction";
import { DangerZone } from "./DangerZone";
import { DeleteAccountPanel } from "./DeleteAccountPanel";

/** Your account: who you're signed in as, signing out, and deleting the account. */
export function AccountView() {
  const router = useRouter();
  const params = useSearchParams();
  const { data: me } = useMe();
  // ?delete=1 reopens the panel after confirming with Google (a full-page redirect).
  const [deleting, setDeleting] = React.useState(params.get("delete") === "1");

  const profile = cachedProfile();
  const name = `${profile.firstName ?? ""} ${profile.lastName ?? ""}`.trim();
  const email = profile.email ?? "";

  async function signOut() {
    await logout();
    router.push("/");
  }

  function closeDelete() {
    setDeleting(false);
    if (params.get("delete")) router.replace("/dashboard/profile");
  }

  return (
    <div className="space-y-[16px]">
      <section className="bg-surf border border-brd rounded-[14px] overflow-hidden max-w-[560px] animate-up">
        <div className="p-[13px_17px] border-b border-brd">
          <div className="text-[0.84rem] font-[600] tracking-[-0.02em] text-tx">Account</div>
          <div className="text-[0.68rem] text-tx2 mt-[1px]">You&apos;re signed in as</div>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center gap-[12px] p-[13px_17px]">
          <div className="flex-1 min-w-0">
            <div className="text-[0.86rem] font-[600] text-tx truncate">{name || email}</div>
            <div className="text-[0.75rem] text-tx2 truncate">{email}</div>
          </div>
          <button
            type="button"
            onClick={signOut}
            className="shrink-0 flex items-center gap-[8px] h-[34px] px-[14px] rounded-[8px] border border-brd2 bg-transparent text-tx2 text-[0.78rem] font-[500] cursor-pointer hover:text-tx"
          >
            <LogOut className="w-[14px] h-[14px]" strokeWidth={2} />
            Log out
          </button>
        </div>
      </section>

      <DangerZone hint="Permanent actions on your account.">
        <DangerAction
          label="Delete account"
          description="Permanently delete your account and personal data. Organizations you own must be transferred or deleted first."
          action="Delete account"
          onClick={() => setDeleting(true)}
          disabled={!me}
        />
      </DangerZone>

      <DeleteAccountPanel open={deleting} onClose={closeDelete} email={email} />
    </div>
  );
}
