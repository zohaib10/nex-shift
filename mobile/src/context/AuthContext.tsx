import * as React from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Session } from "@supabase/supabase-js";
import { useQueryClient } from "@tanstack/react-query";
import type { AxiosError } from "axios";
import api, { onBeforeUnverifiedSignOut } from "@/lib/api";
import { AppleSignInError, signInWithApple as appleFlow } from "@/features/auth/utils/apple";
import { GoogleSignInError, signInWithGoogle as googleFlow } from "@/features/auth/utils/google";
import { supabase } from "@/lib/supabase";
import { setPushUser, stopPushOnThisPhone, unregisterDevices } from "@/features/notifications/utils/push";
import { flushAnalytics, resetAnalytics, track } from "@/lib/analytics";
import { DISMISSED_TIPS_KEY } from "@/features/assistant/hooks/useDismissedTips";

export interface Profile {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  /** Given at sign-up; empty for Google and Apple sign-ups. */
  phoneNumber?: string | null;
  emailVerified: boolean;
}

interface AuthValue {
  /** undefined while the stored session loads. */
  session: Session | null | undefined;
  profile: Profile | null;
  /** True until we know whether someone is signed in. */
  loading: boolean;
  /** Each resolves the profile signed in to (null if they cancelled), e.g. to check a re-sign-in is the same person. */
  signIn: (email: string, password: string) => Promise<Profile>;
  /** Google sign-in or sign-up. Resolves null if they closed the browser. */
  signInWithGoogle: () => Promise<Profile | null>;
  /** Sign in with Apple (iOS), sign-in or sign-up. Resolves null if they cancelled. */
  signInWithApple: () => Promise<Profile | null>;
  /**
   * Check the 6-digit code emailed at sign-up; on success they're signed in
   * (the backend hands back a one-time Supabase token). Throws a SignInError;
   * `verifiedButSignedOut` means the email is verified but they must sign in.
   */
  verifyEmail: (email: string, code: string) => Promise<Profile>;
  /** `local`: forget the session on this device only, without asking Supabase (e.g. after the account is deleted). */
  signOut: (options?: { local?: boolean }) => Promise<void>;
  /** After editing your details: the saved profile from PATCH /auth/me. */
  replaceProfile: (profile: Profile) => void;
}

const AuthContext = React.createContext<AuthValue | null>(null);

/**
 * Thrown by the sign-in functions with a message to show as-is.
 * `needsVerification`: the email isn't verified yet; send them to the code
 * screen for this address. `verifiedButSignedOut`: verified, sign in next.
 */
export class SignInError extends Error {
  constructor(
    message: string,
    readonly detail: { needsVerification?: string; verifiedButSignedOut?: boolean } = {}
  ) {
    super(message);
  }
}

/** Our profile for the current Supabase session; null if they must verify their email first. */
async function syncProfile(): Promise<Profile | null> {
  const { data } = await api.post<Profile>("/auth/sync");
  return data.emailVerified ? data : null;
}

/**
 * Hand Apple's one-time authorization code to the backend, which keeps a
 * refresh token so Apple access can be revoked when the account is deleted
 * (App Store rule). Never fails the sign-in: without it, deleting the account
 * asks them to sign in with Apple again.
 */
async function saveAppleAuthorization(authorizationCode: string) {
  try {
    await api.post("/auth/apple/authorization", { authorizationCode });
  } catch {
    // Logged by the backend; nothing for the person to do now.
  }
}

/** Email and password sign-in, then our profile. Signs back out and throws a SignInError if anything fails. */
async function passwordSignIn(email: string, password: string): Promise<Profile> {
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error) {
    if (error.code === "email_not_confirmed") {
      throw new SignInError("Verify your email first.", { needsVerification: email.trim() });
    }
    throw new SignInError("Incorrect email or password. Please try again.");
  }
  try {
    const p = await syncProfile();
    if (!p) throw new SignInError("Verify your email first.", { needsVerification: email.trim() });
    return p;
  } catch (e) {
    await supabase.auth.signOut({ scope: "local" });
    throw e instanceof SignInError ? e : new SignInError("Couldn't sign you in. Check your connection and try again.");
  }
}

/**
 * Verify the sign-up code, then sign in with the one-time token the backend
 * returns (as web's useVerifyEmail does), then our profile.
 */
async function codeSignIn(email: string, code: string): Promise<Profile> {
  let tokenHash: string | null;
  try {
    ({ data: { tokenHash } } = await api.post<{ verified: boolean; tokenHash: string | null }>("/auth/verify-email", { email: email.trim(), code }));
  } catch (e) {
    const msg = (e as AxiosError<{ message?: string | string[] }>).response?.data?.message;
    throw new SignInError((Array.isArray(msg) ? msg[0] : msg) || "Couldn't check the code. Check your connection and try again.");
  }
  const verifiedButSignedOut = new SignInError("Your email is verified. Sign in to continue.", { verifiedButSignedOut: true });
  if (!tokenHash) throw verifiedButSignedOut;
  const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "magiclink" });
  if (error) throw verifiedButSignedOut;
  try {
    const p = await syncProfile();
    if (!p) throw verifiedButSignedOut;
    return p;
  } catch {
    await supabase.auth.signOut({ scope: "local" });
    throw verifiedButSignedOut;
  }
}

/** What a provider flow returns: null if they cancelled. */
type FlowResult = { appleAuthorizationCode?: string | null } | null;

/**
 * Google or Apple sign-in (or sign-up), then our profile. `flow` opens the
 * provider and starts the Supabase session; it resolves null if they
 * cancelled, and throws `flowError` with a message to show. Null if cancelled.
 */
async function providerSignIn(
  provider: "Google" | "Apple",
  flow: () => Promise<FlowResult>,
  flowError: new (...args: never[]) => Error
): Promise<Profile | null> {
  let result: FlowResult;
  try {
    result = await flow();
    if (!result) return null;
  } catch (e) {
    throw new SignInError(e instanceof flowError ? e.message : `Couldn't sign in with ${provider}. Try again.`);
  }
  try {
    // The first sign-in creates the account (backend /auth/sync), as on the web.
    // Returning people (and an existing account Supabase linked by verified
    // email) are found by their Supabase id, keeping their organizations.
    const p = await syncProfile();
    if (!p) throw new SignInError(`Couldn't finish signing you in with ${provider}.`);
    if (result.appleAuthorizationCode) await saveAppleAuthorization(result.appleAuthorizationCode);
    return p;
  } catch (e) {
    await supabase.auth.signOut({ scope: "local" });
    if (e instanceof SignInError) throw e;
    const status = (e as AxiosError).response?.status;
    throw new SignInError(
      status === 409
        ? "An account with this email already exists. Sign in with your email and password."
        : "Couldn't sign you in. Check your connection and try again."
    );
  }
}

const googleResult = async (): Promise<FlowResult> => ((await googleFlow()) ? {} : null);
const appleResult = async (): Promise<FlowResult> => {
  const r = await appleFlow();
  return r ? { appleAuthorizationCode: r.authorizationCode } : null;
};

/**
 * Who is signed in. The Supabase session (kept on the device) authenticates
 * API calls; the profile is ours, from POST /auth/sync, as on the web.
 */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const qc = useQueryClient();
  const [session, setSession] = React.useState<Session | null | undefined>(undefined);
  const [profile, setProfile] = React.useState<Profile | null>(null);
  const [syncing, setSyncing] = React.useState(false);
  // While signIn / signInWithGoogle / signInWithApple run, they load the profile themselves; the
  // restore effect below must not sync in parallel (a first Google or Apple sign-in
  // creates the account, and two creates at once would collide).
  const interactive = React.useRef(false);

  React.useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      if (!next) {
        setProfile(null);
        qc.clear();
        // Nia's dismissed suggestions were this person's.
        void AsyncStorage.removeItem(DISMISSED_TIPS_KEY);
        // Every way of signing out ends here, including a session that expired
        // or was ended elsewhere: nothing more should reach this phone.
        void stopPushOnThisPhone();
        // Nor should anything queued be sent as whoever signs in next.
        resetAnalytics();
      }
    });
    // Signed out for an unverified email: the session still works, so remove this phone first.
    onBeforeUnverifiedSignOut(() => unregisterDevices());
    return () => data.subscription.unsubscribe();
  }, [qc]);

  // A stored session from last time: load the profile once.
  const userId = session?.user.id;
  React.useEffect(() => {
    if (!userId || profile || interactive.current) return;
    setSyncing(true);
    syncProfile()
      .then(async (p) => {
        if (p) setProfile(p);
        else await supabase.auth.signOut({ scope: "local" });
      })
      .catch(async () => {
        await supabase.auth.signOut({ scope: "local" });
      })
      .finally(() => setSyncing(false));
  }, [userId, profile]);

  const signIn = React.useCallback(async (email: string, password: string) => {
    interactive.current = true;
    try {
      const p = await passwordSignIn(email, password);
      setProfile(p);
      return p;
    } finally {
      interactive.current = false;
    }
  }, []);

  const withProvider = React.useCallback(async (signInWith: () => Promise<Profile | null>) => {
    interactive.current = true;
    try {
      const p = await signInWith();
      if (p) setProfile(p);
      return p;
    } finally {
      interactive.current = false;
    }
  }, []);
  const signInWithGoogle = React.useCallback(
    () => withProvider(() => providerSignIn("Google", googleResult, GoogleSignInError)),
    [withProvider]
  );
  const signInWithApple = React.useCallback(
    () => withProvider(() => providerSignIn("Apple", appleResult, AppleSignInError)),
    [withProvider]
  );

  const verifyEmail = React.useCallback(async (email: string, code: string) => {
    interactive.current = true;
    try {
      const p = await codeSignIn(email, code);
      setProfile(p);
      return p;
    } finally {
      interactive.current = false;
    }
  }, []);

  const signOut = React.useCallback(async (options?: { local?: boolean }) => {
    // Signing out is global (Supabase's default): it ends this person's
    // sessions on every phone, which then can't remove themselves. So, while
    // this session still works, stop pushes to all their phones first.
    // (After an account deletion the backend has already removed them.)
    if (!options?.local) {
      // Reported by the app (the server can't see a sign-out); sent while the session still works.
      track("USER_LOGGED_OUT");
      await flushAnalytics();
      await unregisterDevices({ everywhere: true });
    }
    resetAnalytics();
    await supabase.auth.signOut(options?.local ? { scope: "local" } : undefined);
  }, []);

  // Pushes shown while the app is open are only this person's.
  const signedInId = session ? (profile?.id ?? null) : null;
  React.useEffect(() => setPushUser(signedInId), [signedInId]);

  const loading = session === undefined || (!!session && !profile && syncing);
  return (
    <AuthContext.Provider value={{ session, profile: session ? profile : null, loading, signIn, signInWithGoogle, signInWithApple, verifyEmail, signOut, replaceProfile: setProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthValue {
  const ctx = React.useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
