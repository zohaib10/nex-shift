import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { supabase } from "@/lib/supabase";

// Lets the auth browser hand its result back if the app was reopened by the redirect.
WebBrowser.maybeCompleteAuthSession();

/** Thrown with a message to show as-is. */
export class GoogleSignInError extends Error {}

/**
 * Where Google (via Supabase) sends people back: `nexshift://auth/callback`
 * in a build, `exp://<host>:8081/--/auth/callback` in Expo Go. Both must be
 * in Supabase → Authentication → URL Configuration → Redirect URLs.
 */
export const GOOGLE_REDIRECT_URL = Linking.createURL("auth/callback");

/**
 * Google sign-in (and sign-up: the first sign-in creates the account, as on
 * the web). Opens Google in an in-app browser and swaps the returned code for
 * a Supabase session (PKCE). Resolves false if they closed the browser.
 */
export async function signInWithGoogle(): Promise<boolean> {
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: GOOGLE_REDIRECT_URL, skipBrowserRedirect: true },
  });
  if (error || !data.url) throw new GoogleSignInError("Couldn't start Google sign-in. Try again.");

  const result = await WebBrowser.openAuthSessionAsync(data.url, GOOGLE_REDIRECT_URL);
  if (result.type !== "success") return false;

  const url = new URL(result.url);
  // Supabase reports failures in the query or, for some errors, the fragment.
  const params = new URLSearchParams(url.search || url.hash.replace(/^#/, "?"));
  const code = params.get("code");
  if (!code) {
    throw new GoogleSignInError(params.get("error_description")?.replace(/\+/g, " ") || "Google sign-in didn't finish. Try again.");
  }
  const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
  if (exchangeError) throw new GoogleSignInError("Google sign-in didn't finish. Try again.");
  return true;
}
