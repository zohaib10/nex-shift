import * as React from "react";
import type { Session } from "@supabase/supabase-js";
import { useQueryClient } from "@tanstack/react-query";
import type { AxiosError } from "axios";
import api from "@/lib/api";
import { GoogleSignInError, signInWithGoogle as googleFlow } from "@/features/auth/utils/google";
import { supabase } from "@/lib/supabase";

export interface Profile {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  emailVerified: boolean;
}

interface AuthValue {
  /** undefined while the stored session loads. */
  session: Session | null | undefined;
  profile: Profile | null;
  /** True until we know whether someone is signed in. */
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  /** Google sign-in or sign-up. Resolves without signing in if they closed the browser. */
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = React.createContext<AuthValue | null>(null);

/** Thrown by signIn with a message to show as-is. */
export class SignInError extends Error {}

/** Our profile for the current Supabase session; null if they must verify their email first. */
async function syncProfile(): Promise<Profile | null> {
  const { data } = await api.post<Profile>("/auth/sync");
  return data.emailVerified ? data : null;
}

/** Email and password sign-in, then our profile. Signs back out and throws a SignInError if anything fails. */
async function passwordSignIn(email: string, password: string): Promise<Profile> {
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error) {
    throw new SignInError(
      error.code === "email_not_confirmed"
        ? "Verify your email first. Open the link from your sign-up email, or sign in on the web to get a new code."
        : "Incorrect email or password. Please try again."
    );
  }
  try {
    const p = await syncProfile();
    if (!p) throw new SignInError("Verify your email first. Sign in on the web to get a verification code.");
    return p;
  } catch (e) {
    await supabase.auth.signOut({ scope: "local" });
    throw e instanceof SignInError ? e : new SignInError("Couldn't sign you in. Check your connection and try again.");
  }
}

/** Google sign-in (or sign-up), then our profile. Null if they closed the browser. */
async function googleSignIn(): Promise<Profile | null> {
  try {
    if (!(await googleFlow())) return null;
  } catch (e) {
    throw new SignInError(e instanceof GoogleSignInError ? e.message : "Couldn't sign in with Google. Try again.");
  }
  try {
    // The first Google sign-in creates the account (backend /auth/sync), as on the web.
    const p = await syncProfile();
    if (!p) throw new SignInError("Couldn't finish signing you in with Google.");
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

/**
 * Who is signed in. The Supabase session (kept on the device) authenticates
 * API calls; the profile is ours, from POST /auth/sync, as on the web.
 */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const qc = useQueryClient();
  const [session, setSession] = React.useState<Session | null | undefined>(undefined);
  const [profile, setProfile] = React.useState<Profile | null>(null);
  const [syncing, setSyncing] = React.useState(false);
  // While signIn / signInWithGoogle run, they load the profile themselves; the
  // restore effect below must not sync in parallel (a first Google sign-in
  // creates the account, and two creates at once would collide).
  const interactive = React.useRef(false);

  React.useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      if (!next) {
        setProfile(null);
        qc.clear();
      }
    });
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
      setProfile(await passwordSignIn(email, password));
    } finally {
      interactive.current = false;
    }
  }, []);

  const signInWithGoogle = React.useCallback(async () => {
    interactive.current = true;
    try {
      const p = await googleSignIn();
      if (p) setProfile(p);
    } finally {
      interactive.current = false;
    }
  }, []);

  const signOut = React.useCallback(async () => {
    await supabase.auth.signOut();
  }, []);

  const loading = session === undefined || (!!session && !profile && syncing);
  return (
    <AuthContext.Provider value={{ session, profile: session ? profile : null, loading, signIn, signInWithGoogle, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthValue {
  const ctx = React.useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
