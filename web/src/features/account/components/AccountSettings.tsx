"use client";

import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { cachedProfile, logout } from "@/lib/session";

/** Settings → Account: who you're signed in as, and logging out. Shown to everyone. */
export function AccountSettings() {
  const router = useRouter();
  const profile = cachedProfile();
  const name = `${profile.firstName ?? ""} ${profile.lastName ?? ""}`.trim();
  const email = profile.email ?? "";

  async function signOut() {
    await logout();
    router.push("/");
  }

  return (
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
  );
}
