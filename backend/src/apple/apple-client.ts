import { createPrivateKey, sign, type KeyObject } from 'crypto';

/**
 * Sign in with Apple's REST API (appleid.apple.com), for the two calls the
 * backend makes: exchanging the app's one-time authorization code for a
 * refresh token, and revoking that token when the account is deleted.
 * Requests are form-encoded; the client secret is a short-lived ES256 JWT
 * signed with the Sign in with Apple key from the Apple Developer portal.
 */

const APPLE_ORIGIN = 'https://appleid.apple.com';
const TIMEOUT_MS = 15_000;
/** Apple allows up to six months; ours lives five minutes, made per call. */
const CLIENT_SECRET_TTL_SECONDS = 300;

export interface AppleConfig {
  teamId: string;
  keyId: string;
  /** The .p8 key's PEM text. */
  privateKey: string;
  /** The app's bundle id: the audience of the app's identity tokens. */
  clientId: string;
}

/**
 * An Apple API failure. `retryable` is true for network errors, timeouts and
 * 5xx; false when Apple rejected the request (bad code, bad credentials).
 * `code` is Apple's `error` field when it sent one (invalid_grant, invalid_client…).
 */
export class AppleApiError extends Error {
  constructor(
    message: string,
    readonly retryable: boolean,
    readonly code?: string,
  ) {
    super(message);
  }
}

const b64url = (data: Buffer | string) =>
  Buffer.from(data).toString('base64url');

export class AppleClient {
  private key: KeyObject;

  constructor(private config: AppleConfig) {
    // Env vars often carry the PEM's newlines as literal "\n".
    this.key = createPrivateKey(config.privateKey.replace(/\\n/g, '\n'));
  }

  /** The `client_secret` JWT Apple requires on every call. */
  clientSecret(now = Math.floor(Date.now() / 1000)): string {
    const header = b64url(
      JSON.stringify({ alg: 'ES256', kid: this.config.keyId }),
    );
    const claims = b64url(
      JSON.stringify({
        iss: this.config.teamId,
        iat: now,
        exp: now + CLIENT_SECRET_TTL_SECONDS,
        aud: APPLE_ORIGIN,
        sub: this.config.clientId,
      }),
    );
    // JWS ES256 needs the raw r||s signature, not DER.
    const signature = sign('sha256', Buffer.from(`${header}.${claims}`), {
      key: this.key,
      dsaEncoding: 'ieee-p1363',
    });
    return `${header}.${claims}.${b64url(signature)}`;
  }

  /**
   * Swaps the authorization code from the app (valid five minutes, single
   * use) for tokens. Returns the refresh token and Apple's user id (`sub`)
   * from the identity token, which came straight from Apple over TLS.
   */
  async exchangeCode(
    code: string,
  ): Promise<{ refreshToken: string; sub: string }> {
    const body = await this.post('/auth/token', {
      grant_type: 'authorization_code',
      code,
    });
    const refreshToken =
      typeof body.refresh_token === 'string' ? body.refresh_token : '';
    const sub =
      typeof body.id_token === 'string' ? jwtSub(body.id_token) : null;
    if (!refreshToken || !sub) {
      throw new AppleApiError('Apple returned no refresh token', false);
    }
    return { refreshToken, sub };
  }

  /**
   * Revokes the refresh token, ending the app's Apple authorization. Apple
   * answers 200 for a token that's already invalid, so this is safe to repeat.
   */
  async revokeRefreshToken(refreshToken: string): Promise<void> {
    await this.post('/auth/revoke', {
      token: refreshToken,
      token_type_hint: 'refresh_token',
    });
  }

  private async post(
    path: string,
    params: Record<string, string>,
  ): Promise<Record<string, unknown>> {
    let res: Response;
    try {
      res = await fetch(`${APPLE_ORIGIN}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: this.config.clientId,
          client_secret: this.clientSecret(),
          ...params,
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (e) {
      throw new AppleApiError(
        `Apple ${path} unreachable: ${(e as Error).name}`,
        true,
      );
    }
    const text = await res.text();
    let body: Record<string, unknown> = {};
    try {
      body = text ? (JSON.parse(text) as Record<string, unknown>) : {};
    } catch {
      // Revoke answers 200 with an empty body; anything else unparseable is just an error below.
    }
    if (!res.ok) {
      const code = typeof body.error === 'string' ? body.error : undefined;
      // Only Apple's error code goes in the message: never the request or token.
      throw new AppleApiError(
        `Apple ${path} failed: ${res.status} ${code ?? ''}`.trim(),
        res.status >= 500,
        code,
      );
    }
    return body;
  }
}

/** The `sub` claim of a JWT, without verifying it (only for tokens fetched from Apple directly). */
function jwtSub(jwt: string): string | null {
  try {
    const payload = JSON.parse(
      Buffer.from(jwt.split('.')[1] ?? '', 'base64url').toString('utf8'),
    ) as {
      sub?: unknown;
    };
    return typeof payload.sub === 'string' ? payload.sub : null;
  } catch {
    return null;
  }
}
