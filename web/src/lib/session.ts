import api from "./api";
import { supabase } from "./supabase";
import { flushAnalytics, resetAnalytics, track } from "./analytics";
import type { SignupResponse } from "@/features/auth/types";

// The Supabase session (managed by supabase-js) is what authenticates API
// calls. `rosta_session` is only a cached copy of our profile for the UI.
const PROFILE_KEY = "rosta_session";

export function saveProfile(profile: Pick<SignupResponse, "id" | "firstName" | "lastName" | "email">) {
  localStorage.setItem(
    PROFILE_KEY,
    JSON.stringify({
      id: profile.id,
      firstName: profile.firstName,
      lastName: profile.lastName,
      email: profile.email,
    })
  );
}

/** The cached profile for display (empty before sign-in). */
export function cachedProfile(): { id?: string; firstName?: string; lastName?: string; email?: string } {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(localStorage.getItem(PROFILE_KEY) || "{}") as { id?: string; firstName?: string; lastName?: string; email?: string };
  } catch {
    return {};
  }
}

/** Fetch (or, after a first OAuth login, create) our profile for the current Supabase session. */
export function syncProfile(): Promise<SignupResponse> {
  // Callers at the same moment (React runs effects twice in development; the
  // session event and getSession both fire) share one request, so a first
  // sign-in doesn't try to create the account twice.
  syncing ??= api
    .post<SignupResponse>("/auth/sync")
    .then(({ data }) => {
      saveProfile(data);
      return data;
    })
    .finally(() => {
      syncing = null;
    });
  return syncing;
}
let syncing: Promise<SignupResponse> | null = null;

/** True only if both the Supabase session and the cached profile exist. */
export async function hasSession(): Promise<boolean> {
  if (!localStorage.getItem(PROFILE_KEY)) return false;
  const { data } = await supabase.auth.getSession();
  if (!data.session) {
    localStorage.removeItem(PROFILE_KEY);
    return false;
  }
  return true;
}

// An invite someone opened while logged out. It survives the trip through
// signup, email verification, login or Google, then brings them back to it.
const PENDING_INVITE_KEY = "rosta_pending_invite";

export function savePendingInvite(token: string) {
  try { localStorage.setItem(PENDING_INVITE_KEY, token); } catch {}
}

export function clearPendingInvite() {
  try { localStorage.removeItem(PENDING_INVITE_KEY); } catch {}
}

export function pendingInviteToken(): string | null {
  try { return localStorage.getItem(PENDING_INVITE_KEY); } catch { return null; }
}

// Where to land after a sign-in that leaves the page (Google), e.g. back to
// the delete-account panel after confirming it's them. Same-site paths only.
const RETURN_PATH_KEY = "rosta_return_path";

export function saveReturnPath(path: string) {
  if (!path.startsWith("/") || path.startsWith("//")) return;
  try { sessionStorage.setItem(RETURN_PATH_KEY, path); } catch {}
}

function takeReturnPath(): string | null {
  try {
    const path = sessionStorage.getItem(RETURN_PATH_KEY);
    sessionStorage.removeItem(RETURN_PATH_KEY);
    return path && path.startsWith("/") && !path.startsWith("//") ? path : null;
  } catch {
    return null;
  }
}

// Confirming "it's you" with Google leaves the page; if they pick another
// Google account, the browser comes back signed in as someone else. The id
// saved here lets /auth/callback notice and refuse to carry on.
const REAUTH_USER_KEY = "rosta_reauth_user";

export function expectReauthAs(userId: string) {
  try { sessionStorage.setItem(REAUTH_USER_KEY, userId); } catch {}
}

/** True if a confirmation was pending and the account that came back isn't the one that started it. Clears it either way. */
export function takeReauthMismatch(signedInUserId: string): boolean {
  try {
    const expected = sessionStorage.getItem(REAUTH_USER_KEY);
    sessionStorage.removeItem(REAUTH_USER_KEY);
    return !!expected && expected !== signedInUserId;
  } catch {
    return false;
  }
}

/** Where to go after logging in: a saved return path, a pending invite, else the dashboard. */
export function postLoginPath(): string {
  const returnTo = takeReturnPath();
  if (returnTo) return returnTo;
  const token = pendingInviteToken();
  return token ? `/invite?token=${encodeURIComponent(token)}` : "/dashboard";
}

/**
 * Log out everywhere (Supabase's default, global scope), which also ends the
 * phone app's sessions: so first, while this session still works, stop push
 * notifications to all of the person's phones. `local`: forget the session in
 * this browser only, without asking Supabase (e.g. after the account is
 * deleted, when the backend has already removed everything).
 */
export async function logout(options?: { local?: boolean }) {
  if (!options?.local) {
    // Reported by the app (the server can't see a sign-out); sent while the session still works.
    track("USER_LOGGED_OUT");
    await flushAnalytics();
    try {
      await api.delete("/auth/me/push-devices", { data: { everywhere: true }, timeout: 5000 });
    } catch {
      // Best effort: logging out must still work. Phones whose session ended
      // stop receiving pushes themselves (see the mobile app's sign-out).
    }
  }
  localStorage.removeItem(PROFILE_KEY);
  resetAnalytics();
  await supabase.auth.signOut(options?.local ? { scope: "local" } : undefined);
}
