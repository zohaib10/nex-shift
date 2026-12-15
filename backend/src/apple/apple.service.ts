import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { User as SupabaseUser } from '@supabase/supabase-js';
import { PrismaService } from '../prisma/prisma.service';
import { AppleApiError, AppleClient } from './apple-client';
import { decryptToken, encryptToken, parseEncryptionKey } from './token-crypto';

/** Apple's user id for this Supabase user, if they have Sign in with Apple linked. */
export function appleIdentitySub(supabaseUser: SupabaseUser): string | null {
  const identity = supabaseUser.identities?.find((i) => i.provider === 'apple');
  if (!identity) return null;
  const sub = (identity.identity_data as { sub?: unknown } | undefined)?.sub;
  return typeof sub === 'string' ? sub : identity.id;
}

/**
 * Sign in with Apple tokens, kept so the authorization can be revoked when
 * the account is deleted (App Store guideline 5.1.1(v)). The iOS app sends
 * its one-time authorization code after each Apple sign-in; we swap it for a
 * refresh token and store that encrypted. Needs APPLE_TEAM_ID, APPLE_KEY_ID,
 * APPLE_PRIVATE_KEY, APPLE_TOKEN_ENCRYPTION_KEY (and APPLE_CLIENT_ID, which
 * defaults to the bundle id). Without them Apple sign-in still works; tokens
 * just aren't stored or revoked, and that's logged.
 */
@Injectable()
export class AppleService {
  private readonly logger = new Logger(AppleService.name);
  private readonly client: AppleClient | null = null;
  private readonly key: Buffer | null;

  constructor(
    config: ConfigService,
    private prisma: PrismaService,
  ) {
    this.key = parseEncryptionKey(
      config.get<string>('APPLE_TOKEN_ENCRYPTION_KEY'),
    );
    const teamId = config.get<string>('APPLE_TEAM_ID');
    const keyId = config.get<string>('APPLE_KEY_ID');
    const privateKey = config.get<string>('APPLE_PRIVATE_KEY');
    const clientId =
      config.get<string>('APPLE_CLIENT_ID') ?? 'com.nexshift.mobile';
    if (teamId && keyId && privateKey && this.key) {
      try {
        this.client = new AppleClient({ teamId, keyId, privateKey, clientId });
      } catch {
        this.logger.error(
          'apple: APPLE_PRIVATE_KEY is not a valid private key; revocation disabled',
        );
      }
    } else if (teamId || keyId || privateKey) {
      this.logger.error(
        'apple: incomplete Apple configuration; revocation disabled',
      );
    }
  }

  /** Whether tokens can be stored and revoked. */
  get configured(): boolean {
    return this.client !== null;
  }

  async hasCredential(userId: string): Promise<boolean> {
    return (await this.prisma.appleCredential.count({ where: { userId } })) > 0;
  }

  /**
   * Swap the app's authorization code for a refresh token and store it,
   * replacing any earlier one. The code must belong to this user's linked
   * Apple identity.
   */
  async storeAuthorization(
    userId: string,
    supabaseUser: SupabaseUser,
    authorizationCode: string,
  ): Promise<{ stored: boolean }> {
    const expectedSub = appleIdentitySub(supabaseUser);
    if (!expectedSub) {
      throw new BadRequestException(
        'This account has no Sign in with Apple linked',
      );
    }
    if (!this.client || !this.key) {
      this.logger.warn(
        `apple: token not stored user=${userId} reason=not_configured`,
      );
      return { stored: false };
    }

    let tokens: { refreshToken: string; sub: string };
    try {
      tokens = await this.client.exchangeCode(authorizationCode);
    } catch (e) {
      const err = e as AppleApiError;
      this.logger.warn(
        `apple: code exchange failed user=${userId} code=${err.code ?? 'none'} retryable=${err.retryable}`,
      );
      throw new BadRequestException(
        "Couldn't confirm your Apple sign-in. Sign in with Apple again.",
      );
    }
    if (tokens.sub !== expectedSub) {
      // A code for some other Apple ID: revoke it rather than keep it.
      await this.client
        .revokeRefreshToken(tokens.refreshToken)
        .catch(() => undefined);
      this.logger.warn(`apple: code for another Apple ID user=${userId}`);
      throw new BadRequestException(
        'That Apple ID is not the one linked to this account.',
      );
    }

    const refreshToken = encryptToken(tokens.refreshToken, this.key);
    await this.prisma.appleCredential.upsert({
      where: { userId },
      create: { userId, appleSub: tokens.sub, refreshToken },
      update: { appleSub: tokens.sub, refreshToken },
    });
    this.logger.log(`apple: token stored user=${userId}`);
    return { stored: true };
  }

  /**
   * Revoke and forget the user's stored Apple token. Resolves 'none' if
   * there's nothing stored, 'revoked' once Apple confirms (or says the token
   * was already invalid). Throws if it can't be revoked yet: the caller keeps
   * the deletion pending and retries.
   */
  async revokeForUser(userId: string): Promise<'revoked' | 'none'> {
    const credential = await this.prisma.appleCredential.findUnique({
      where: { userId },
    });
    if (!credential) return 'none';
    if (!this.client || !this.key) {
      throw new AppleApiError(
        'Apple revocation is not configured',
        false,
        'not_configured',
      );
    }
    const token = decryptToken(credential.refreshToken, this.key);
    try {
      await this.client.revokeRefreshToken(token);
    } catch (e) {
      // invalid_grant: the token had already expired or been revoked (e.g. the
      // person removed NexShift in their Apple ID settings). Nothing left to revoke.
      if (!(e instanceof AppleApiError && e.code === 'invalid_grant')) throw e;
    }
    await this.prisma.appleCredential.deleteMany({ where: { userId } });
    return 'revoked';
  }
}
