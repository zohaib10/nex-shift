import { ForbiddenException } from '@nestjs/common';

/** How recently someone must have signed in to delete an account or organization. */
export const RECENT_AUTH_MAX_AGE_SECONDS = 10 * 60;

/**
 * When the session behind this Supabase access token signed in, in Unix
 * seconds: the newest `amr` entry (password, OAuth, id token…). Refreshing a
 * session keeps `amr`, so this is the last real sign-in, not the last refresh.
 * Only call it on a token AuthGuard has verified.
 */
export function signedInAt(accessToken: string): number | null {
  try {
    const payload = JSON.parse(
      Buffer.from(accessToken.split('.')[1] ?? '', 'base64url').toString(
        'utf8',
      ),
    ) as { amr?: { timestamp?: unknown }[] };
    const times = (payload.amr ?? [])
      .map((a) => a.timestamp)
      .filter((t): t is number => typeof t === 'number');
    return times.length ? Math.max(...times) : null;
  } catch {
    return null;
  }
}

export function isRecentSignIn(accessToken: string, now = Date.now()): boolean {
  const at = signedInAt(accessToken);
  return at !== null && now / 1000 - at <= RECENT_AUTH_MAX_AGE_SECONDS;
}

/**
 * 403 REAUTH_REQUIRED unless they signed in within the last ten minutes.
 * Clients catch the code, ask the person to sign in again, and retry. (Not
 * 401: the web client signs out on 401.)
 */
export function assertRecentSignIn(accessToken: string) {
  if (!isRecentSignIn(accessToken)) {
    throw new ForbiddenException({
      code: 'REAUTH_REQUIRED',
      message: 'For your security, sign in again to continue.',
    });
  }
}
