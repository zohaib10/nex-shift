import { Redirect } from "expo-router";

/**
 * Google sign-in's redirect (nexshift://auth/callback). The in-app browser
 * normally catches it first (features/auth/utils/google.ts); if the OS opens
 * the app with it instead, land on Home (or login, if signed out).
 */
export default function AuthCallback() {
  return <Redirect href="/" />;
}
