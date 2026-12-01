import Constants from "expo-constants";

/**
 * The backend's URL. EXPO_PUBLIC_API_URL wins. Without it, in development, use
 * the machine running Metro on port 3001: that works from the iOS simulator,
 * the Android emulator and a phone on the same Wi-Fi alike, since Metro's
 * host is an address they can all reach.
 */
function apiUrl(): string {
  if (process.env.EXPO_PUBLIC_API_URL) return process.env.EXPO_PUBLIC_API_URL;
  const host = Constants.expoConfig?.hostUri?.split(":")[0];
  return host ? `http://${host}:3001` : "http://localhost:3001";
}

export const API_URL = apiUrl();
export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "";
/** The web app, for what the phone app leaves to it (sign-up, team, settings). */
export const WEB_URL = process.env.EXPO_PUBLIC_WEB_URL ?? "http://localhost:3000";
