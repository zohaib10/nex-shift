import { supabase } from "@/lib/supabase";
import { cachedProfile, expectReauthAs, saveReturnPath } from "@/lib/session";
import { signInWithGoogle } from "@/features/auth/utils/google";

/**
 * Signing in again before a destructive action (the backend wants a sign-in
 * within the last few minutes). Both replace the current session with a fresh
 * one for the same account.
 */

/** Confirm with the account's password (always this account: the email comes from the current session). Resolves an error message, or null on success. */
export async function reauthWithPassword(password: string): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  const email = data.session?.user.email;
  if (!email) return "Your session has ended. Sign in again.";
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  return error ? "That password isn't right. Try again." : null;
}

/**
 * Confirm with Google: a full-page redirect through Google and /auth/callback,
 * which then brings them back to `returnTo` (e.g. the profile page with the
 * delete panel open). The callback refuses a different account than this one
 * (`takeReauthMismatch`). Resolves an error message if it couldn't start.
 */
export async function reauthWithGoogle(returnTo: string): Promise<string | null> {
  const userId = cachedProfile().id;
  if (userId) expectReauthAs(userId);
  saveReturnPath(returnTo);
  return signInWithGoogle();
}
