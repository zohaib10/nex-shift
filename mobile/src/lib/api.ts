import { Platform } from "react-native";
import axios, { type AxiosError } from "axios";
import Constants from "expo-constants";
import * as Crypto from "expo-crypto";
import { API_URL } from "./env";
import { supabase } from "./supabase";

/** The backend client. Same contract as web/src/lib/api.ts. */
const api = axios.create({
  baseURL: API_URL,
  headers: { "Content-Type": "application/json" },
  timeout: 15_000,
});

/** Which app this is, for the backend's logs (`client=ios`); web sends `web`. */
const CLIENT = Platform.OS === "android" ? "android" : "ios";
const VERSION = Constants.expoConfig?.version;

/**
 * The headers every call sends: the Supabase access token (getSession()
 * refreshes it if it's expired), and what's calling: the platform, the app
 * version, and a new id per request, which the backend puts on every log
 * line the request writes and returns as X-Request-Id. Also used by the
 * assistant's streaming calls, made with expo/fetch.
 */
export async function apiHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { "X-Client": CLIENT, "X-Request-Id": Crypto.randomUUID() };
  if (VERSION) headers["X-Client-Version"] = VERSION;
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

api.interceptors.request.use(async (config) => {
  for (const [k, v] of Object.entries(await apiHeaders())) config.headers[k] = v;
  return config;
});

/** Runs before the app signs itself out on a 403 EMAIL_NOT_VERIFIED, while the session still works. Set by AuthContext. */
let beforeUnverifiedSignOut: () => Promise<void> = () => Promise.resolve();
export function onBeforeUnverifiedSignOut(fn: () => Promise<void>) {
  beforeUnverifiedSignOut = fn;
}

// 401: the session is gone or revoked. 403 EMAIL_NOT_VERIFIED: not verified yet
// (the session still works, so AuthContext's hook can tidy up first). Either
// way sign out locally; AuthContext sees it and shows the login screen.
api.interceptors.response.use(
  (res) => res,
  async (error: AxiosError<{ code?: string }>) => {
    const status = error.response?.status;
    // Removing a phone at sign-out must not start another sign-out.
    if (error.config?.url?.includes("/auth/me/push-devices")) return Promise.reject(error);
    const unverified = status === 403 && error.response?.data?.code === "EMAIL_NOT_VERIFIED";
    if (status === 401 || unverified) {
      if (unverified) await beforeUnverifiedSignOut();
      await supabase.auth.signOut({ scope: "local" });
    }
    return Promise.reject(error);
  }
);

export type ApiError = AxiosError<{ message: string | string[] }>;

/** The backend's message for a failed request, or `fallback`. */
export function apiErrorMessage(err: ApiError | null | undefined, fallback: string): string {
  if (err && !err.response) return "Can't reach the server. Check your connection.";
  const msg = err?.response?.data?.message;
  return Array.isArray(msg) ? msg[0] : msg || fallback;
}

export default api;
