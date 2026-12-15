import { createPublicKey, generateKeyPairSync, verify } from 'crypto';
import { AppleApiError, AppleClient } from './apple-client';

const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
const config = {
  teamId: 'TEAM123',
  keyId: 'KEY123',
  privateKey: pem,
  clientId: 'com.nexshift.mobile',
};

const b64json = (s: string) =>
  JSON.parse(Buffer.from(s, 'base64url').toString('utf8')) as Record<
    string,
    unknown
  >;
const idToken = (sub: string) =>
  `x.${Buffer.from(JSON.stringify({ sub })).toString('base64url')}.y`;

function mockFetch(status: number, body: unknown) {
  const fn = jest.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    text: () => Promise.resolve(body === undefined ? '' : JSON.stringify(body)),
  });
  global.fetch = fn;
  return fn;
}

describe('AppleClient', () => {
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
  });

  it('signs an ES256 client secret Apple accepts', () => {
    const now = 1_700_000_000;
    const [h, c, s] = new AppleClient(config).clientSecret(now).split('.');
    expect(b64json(h)).toEqual({ alg: 'ES256', kid: 'KEY123' });
    expect(b64json(c)).toEqual({
      iss: 'TEAM123',
      iat: now,
      exp: now + 300,
      aud: 'https://appleid.apple.com',
      sub: 'com.nexshift.mobile',
    });
    const ok = verify(
      'sha256',
      Buffer.from(`${h}.${c}`),
      {
        key: createPublicKey(privateKey),
        dsaEncoding: 'ieee-p1363',
      },
      Buffer.from(s, 'base64url'),
    );
    expect(ok).toBe(true);
  });

  it('accepts a PEM with escaped newlines from an env var', () => {
    expect(
      () =>
        new AppleClient({ ...config, privateKey: pem.replace(/\n/g, '\\n') }),
    ).not.toThrow();
  });

  it('exchanges a code with form-encoded credentials', async () => {
    const fetchFn = mockFetch(200, {
      refresh_token: 'rt',
      id_token: idToken('apple-sub'),
    });
    await expect(
      new AppleClient(config).exchangeCode('code-1'),
    ).resolves.toEqual({ refreshToken: 'rt', sub: 'apple-sub' });
    const [url, init] = fetchFn.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://appleid.apple.com/auth/token');
    const form = init.body as URLSearchParams;
    expect(form.get('grant_type')).toBe('authorization_code');
    expect(form.get('code')).toBe('code-1');
    expect(form.get('client_id')).toBe('com.nexshift.mobile');
    expect(form.get('client_secret')).toBeTruthy();
  });

  it('revokes a refresh token', async () => {
    const fetchFn = mockFetch(200, undefined);
    await new AppleClient(config).revokeRefreshToken('rt');
    const [url, init] = fetchFn.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://appleid.apple.com/auth/revoke');
    expect((init.body as URLSearchParams).get('token_type_hint')).toBe(
      'refresh_token',
    );
  });

  it("marks 5xx and network errors retryable, 4xx not, with Apple's code", async () => {
    mockFetch(503, {});
    await expect(
      new AppleClient(config).revokeRefreshToken('rt'),
    ).rejects.toMatchObject({ retryable: true });
    mockFetch(400, { error: 'invalid_client' });
    await expect(
      new AppleClient(config).revokeRefreshToken('rt'),
    ).rejects.toMatchObject({ retryable: false, code: 'invalid_client' });
    global.fetch = jest.fn().mockRejectedValue(new Error('ECONNRESET'));
    await expect(
      new AppleClient(config).revokeRefreshToken('rt'),
    ).rejects.toBeInstanceOf(AppleApiError);
  });

  it('never puts the token in an error message', async () => {
    mockFetch(400, { error: 'invalid_grant' });
    await expect(
      new AppleClient(config).revokeRefreshToken('super-secret-token'),
    ).rejects.toThrow(
      expect.objectContaining({
        message: expect.not.stringContaining('super-secret-token') as string,
      }) as Error,
    );
  });
});
