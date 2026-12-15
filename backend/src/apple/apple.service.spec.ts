import { BadRequestException, Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { User as SupabaseUser } from '@supabase/supabase-js';
import { generateKeyPairSync, randomBytes } from 'crypto';
import type { PrismaService } from '../prisma/prisma.service';
import { AppleApiError, AppleClient } from './apple-client';
import { AppleService, appleIdentitySub } from './apple.service';
import { encryptToken } from './token-crypto';

const key = randomBytes(32);
const pem = generateKeyPairSync('ec', { namedCurve: 'P-256' })
  .privateKey.export({ type: 'pkcs8', format: 'pem' })
  .toString();
const env: Record<string, string> = {
  APPLE_TEAM_ID: 'T',
  APPLE_KEY_ID: 'K',
  APPLE_PRIVATE_KEY: pem,
  APPLE_TOKEN_ENCRYPTION_KEY: key.toString('base64'),
};
const appleUser = {
  id: 'sb1',
  identities: [
    { provider: 'apple', id: 'x', identity_data: { sub: 'apple-sub' } },
  ],
} as unknown as SupabaseUser;

function setup(config: Record<string, string> = env) {
  const prisma = {
    appleCredential: {
      upsert: jest.fn(),
      findUnique: jest.fn(),
      deleteMany: jest.fn(),
      count: jest.fn(),
    },
  };
  const service = new AppleService(
    { get: (k: string) => config[k] } as unknown as ConfigService,
    prisma as unknown as PrismaService,
  );
  return { service, prisma };
}

describe('AppleService', () => {
  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
  });
  afterEach(() => jest.restoreAllMocks());

  it('finds the Apple identity among several providers', () => {
    const multi = {
      identities: [
        { provider: 'email', id: 'e' },
        { provider: 'google', id: 'g' },
        { provider: 'apple', id: 'a', identity_data: { sub: 'apple-sub' } },
      ],
    } as unknown as SupabaseUser;
    expect(appleIdentitySub(multi)).toBe('apple-sub');
    expect(
      appleIdentitySub({ identities: [] } as unknown as SupabaseUser),
    ).toBeNull();
  });

  it('is unconfigured without credentials, and then stores nothing', async () => {
    const { service, prisma } = setup({});
    expect(service.configured).toBe(false);
    await expect(
      service.storeAuthorization('u1', appleUser, 'code'),
    ).resolves.toEqual({ stored: false });
    expect(prisma.appleCredential.upsert).not.toHaveBeenCalled();
  });

  it('stores the refresh token encrypted after a matching exchange', async () => {
    jest
      .spyOn(AppleClient.prototype, 'exchangeCode')
      .mockResolvedValue({ refreshToken: 'rt-plain', sub: 'apple-sub' });
    const { service, prisma } = setup();
    await expect(
      service.storeAuthorization('u1', appleUser, 'code'),
    ).resolves.toEqual({ stored: true });
    const saved = (
      (prisma.appleCredential.upsert.mock.calls as unknown[][])[0][0] as {
        create: { refreshToken: string };
      }
    ).create;
    expect(saved.refreshToken).not.toContain('rt-plain');
  });

  it('refuses (and revokes) a code for a different Apple ID', async () => {
    jest
      .spyOn(AppleClient.prototype, 'exchangeCode')
      .mockResolvedValue({ refreshToken: 'rt', sub: 'someone-else' });
    const revoke = jest
      .spyOn(AppleClient.prototype, 'revokeRefreshToken')
      .mockResolvedValue();
    const { service, prisma } = setup();
    await expect(
      service.storeAuthorization('u1', appleUser, 'code'),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(revoke).toHaveBeenCalledWith('rt');
    expect(prisma.appleCredential.upsert).not.toHaveBeenCalled();
  });

  it('refuses users without Apple linked', async () => {
    const { service } = setup();
    await expect(
      service.storeAuthorization(
        'u1',
        { identities: [] } as unknown as SupabaseUser,
        'code',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("revokes and forgets the token; 'none' when nothing is stored", async () => {
    const revoke = jest
      .spyOn(AppleClient.prototype, 'revokeRefreshToken')
      .mockResolvedValue();
    const { service, prisma } = setup();
    prisma.appleCredential.findUnique.mockResolvedValue(null);
    await expect(service.revokeForUser('u1')).resolves.toBe('none');

    prisma.appleCredential.findUnique.mockResolvedValue({
      refreshToken: encryptToken('rt-plain', key),
    });
    await expect(service.revokeForUser('u1')).resolves.toBe('revoked');
    expect(revoke).toHaveBeenCalledWith('rt-plain');
    expect(prisma.appleCredential.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'u1' },
    });
  });

  it('treats an expired or already-revoked token (invalid_grant) as revoked', async () => {
    jest
      .spyOn(AppleClient.prototype, 'revokeRefreshToken')
      .mockRejectedValue(new AppleApiError('x', false, 'invalid_grant'));
    const { service, prisma } = setup();
    prisma.appleCredential.findUnique.mockResolvedValue({
      refreshToken: encryptToken('rt', key),
    });
    await expect(service.revokeForUser('u1')).resolves.toBe('revoked');
    expect(prisma.appleCredential.deleteMany).toHaveBeenCalled();
  });

  it('keeps the token for a retry when Apple fails temporarily', async () => {
    jest
      .spyOn(AppleClient.prototype, 'revokeRefreshToken')
      .mockRejectedValue(new AppleApiError('x', true));
    const { service, prisma } = setup();
    prisma.appleCredential.findUnique.mockResolvedValue({
      refreshToken: encryptToken('rt', key),
    });
    await expect(service.revokeForUser('u1')).rejects.toMatchObject({
      retryable: true,
    });
    expect(prisma.appleCredential.deleteMany).not.toHaveBeenCalled();
  });
});
