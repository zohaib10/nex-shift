import { Platform } from "react-native";
import * as AppleAuthentication from "expo-apple-authentication";
import * as Crypto from "expo-crypto";
import { supabase } from "@/lib/supabase";

/** Thrown with a message to show as-is. */
export class AppleSignInError extends Error {}

/** Whether this device can show Sign in with Apple (iOS 13+ only). */
export async function appleSignInAvailable(): Promise<boolean> {
  if (Platform.OS !== "ios") return false;
  try {
    return await AppleAuthentication.isAvailableAsync();
  } catch {
    return false;
  }
}

/**
 * Native Sign in with Apple (and sign-up: the first sign-in creates the
 * account, as with Google). Apple signs a token bound to a nonce; Supabase
 * checks it and opens a session. Resolves null if they cancelled, else
 * Apple's one-time authorization code (valid five minutes), which the
 * backend swaps for a refresh token so it can revoke Apple access when the
 * account is deleted.
 *
 * Nonce: Apple gets the SHA-256 of a random value and puts it in the token;
 * Supabase gets the raw value, hashes it and compares, so a stolen token
 * can't be replayed.
 */
export async function signInWithApple(): Promise<{ authorizationCode: string | null } | null> {
  const nonce = Array.from(Crypto.getRandomBytes(32), (b) => b.toString(16).padStart(2, "0")).join("");
  const hashedNonce = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, nonce);

  let credential: AppleAuthentication.AppleAuthenticationCredential;
  try {
    credential = await AppleAuthentication.signInAsync({
      requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL],
      nonce: hashedNonce,
    });
  } catch (e) {
    if ((e as { code?: string }).code === "ERR_REQUEST_CANCELED") return null;
    throw new AppleSignInError("Couldn't start Sign in with Apple. Try again.");
  }
  if (!credential.identityToken) throw new AppleSignInError("Apple didn't return a sign-in token. Try again.");

  const { error } = await supabase.auth.signInWithIdToken({ provider: "apple", token: credential.identityToken, nonce });
  if (error) throw new AppleSignInError("Sign in with Apple didn't finish. Try again.");

  // Apple shares the name only on the first authorization, and never in the
  // token. Save it on the Supabase user (the same user_metadata fields Google
  // fills) so the backend's /auth/sync uses it when it creates the account.
  // Later sign-ins return no name and leave the metadata alone.
  const given = credential.fullName?.givenName?.trim() || "";
  const family = credential.fullName?.familyName?.trim() || "";
  if (given || family) {
    // Best effort: without it the account is still created, named "User".
    await supabase.auth.updateUser({
      data: { given_name: given, family_name: family, full_name: [given, family].filter(Boolean).join(" ") },
    });
  }
  return { authorizationCode: credential.authorizationCode };
}
