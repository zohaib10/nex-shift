"use client";

import * as React from "react";
import { Loader2 } from "lucide-react";
import { reauthWithGoogle, reauthWithPassword } from "../utils/reauth";

/**
 * "Confirm it's you": sign in again with whichever method the account has.
 * Apple-only accounts can't sign in with Apple on the web, so they're sent
 * to the iPhone app.
 */
export function ReauthPrompt({
  providers,
  returnTo,
  onBeforeRedirect,
  onConfirmed,
}: {
  providers: string[];
  /** Where Google brings them back to. */
  returnTo: string;
  /** Save anything the page needs to restore after Google's full-page redirect. */
  onBeforeRedirect?: () => void;
  onConfirmed: () => void;
}) {
  const [password, setPassword] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const hasPassword = providers.includes("email");
  const hasGoogle = providers.includes("google");

  async function confirmPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!password || busy) return;
    setBusy(true);
    setError(null);
    const err = await reauthWithPassword(password);
    setBusy(false);
    if (err) setError(err);
    else {
      setPassword("");
      onConfirmed();
    }
  }

  async function confirmGoogle() {
    setBusy(true);
    setError(null);
    onBeforeRedirect?.();
    const err = await reauthWithGoogle(returnTo);
    // On success the page navigates away to Google.
    if (err) {
      setBusy(false);
      setError("Couldn't open Google. Try again.");
    }
  }

  return (
    <div className="rounded-[10px] border border-brd2 bg-bg p-[12px] space-y-[10px]">
      <div>
        <div className="text-[0.8rem] font-[600] text-tx">Confirm it&apos;s you</div>
        <div className="text-[0.72rem] text-tx2 mt-[2px]">For your security, sign in again before continuing.</div>
      </div>
      {hasPassword && (
        <form onSubmit={confirmPassword} className="flex gap-[8px]">
          <input
            type="password"
            value={password}
            onChange={(e) => { setPassword(e.target.value); setError(null); }}
            placeholder="Your password"
            autoComplete="current-password"
            disabled={busy}
            className="flex-1 min-w-0 h-[38px] px-[12px] rounded-[9px] bg-surf border border-brd2 text-[0.84rem] text-tx outline-none focus:border-acc"
          />
          <button
            type="submit"
            disabled={!password || busy}
            className="shrink-0 h-[38px] px-[14px] rounded-[9px] bg-acc text-[#07090E] text-[0.8rem] font-[600] border-none cursor-pointer disabled:opacity-50"
          >
            {busy ? <Loader2 className="w-[14px] h-[14px] animate-spin" /> : "Confirm"}
          </button>
        </form>
      )}
      {hasGoogle && (
        <button
          type="button"
          onClick={confirmGoogle}
          disabled={busy}
          className="w-full h-[38px] rounded-[9px] border border-brd2 bg-transparent text-tx text-[0.8rem] font-[500] cursor-pointer hover:bg-surf2 disabled:opacity-50"
        >
          Confirm with Google
        </button>
      )}
      {!hasPassword && !hasGoogle && (
        <p className="text-[0.75rem] text-tx2">
          This account signs in with Apple, which works only in the NexShift iPhone app. Open the app and go to Me → Delete account.
        </p>
      )}
      {error && <p className="text-[0.75rem] text-red-500">{error}</p>}
    </div>
  );
}
