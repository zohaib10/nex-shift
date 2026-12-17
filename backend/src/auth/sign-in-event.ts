import type { User as SupabaseUser } from '@supabase/supabase-js';
import { uuidFromKey } from '../transactions/transactions.service';
import type { CreateTransactionEvent } from '../transactions/transaction-event';

/**
 * The USER_LOGGED_IN event for the sign-in behind a verified access token,
 * or null if the token doesn't say. Server-verified: the time and method
 * come from the token's `amr` (Supabase keeps them on refresh), the session
 * from its `session_id`. Its id is derived from both, so however often the
 * apps sync (each launch, each refresh), one sign-in is one event.
 * Only call it on a token AuthGuard has verified.
 */
export function signInEvent(
  userId: string,
  supabaseUser: SupabaseUser,
  accessToken: string | undefined,
): CreateTransactionEvent | null {
  if (!accessToken) return null;
  let payload: {
    session_id?: unknown;
    amr?: { method?: unknown; timestamp?: unknown }[];
  };
  try {
    payload = JSON.parse(
      Buffer.from(accessToken.split('.')[1] ?? '', 'base64url').toString(
        'utf8',
      ),
    ) as typeof payload;
  } catch {
    return null;
  }
  const latest = (payload.amr ?? [])
    .filter(
      (a): a is { method: string; timestamp: number } =>
        typeof a.timestamp === 'number' && typeof a.method === 'string',
    )
    .sort((a, b) => b.timestamp - a.timestamp)[0];
  const sessionId =
    typeof payload.session_id === 'string' ? payload.session_id : null;
  if (!latest || !sessionId) return null;

  return {
    eventId: uuidFromKey(`login:${sessionId}:${latest.timestamp}`),
    timestamp: new Date(latest.timestamp * 1000).toISOString(),
    action: 'USER_LOGGED_IN',
    userId,
    // Supabase's session id isn't a credential: it can't be used to sign in.
    sessionId,
    metadata: {
      authProvider: providerOf(supabaseUser, latest.method),
      authMethod: latest.method,
      reportedBy: 'SERVER',
    },
  };
}

/** EMAIL, GOOGLE or APPLE: the identity signed in with most recently (OAuth methods don't name the provider). */
function providerOf(user: SupabaseUser, method: string): string {
  if (method === 'password' || method === 'otp' || method === 'magiclink')
    return 'EMAIL';
  const latest = [...(user.identities ?? [])].sort(
    (a, b) =>
      Date.parse(b.last_sign_in_at ?? '') - Date.parse(a.last_sign_in_at ?? ''),
  )[0];
  const p = latest?.provider ?? user.app_metadata?.provider ?? 'unknown';
  return p === 'email' ? 'EMAIL' : p.toUpperCase();
}
