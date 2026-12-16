import { ExpoPushClient } from './expo-push-client';

function mockFetch(status: number, body: unknown) {
  const fn = jest.fn().mockResolvedValue({
    ok: status < 300,
    status,
    json: () => Promise.resolve(body),
    text: () => Promise.resolve(JSON.stringify(body)),
  });
  global.fetch = fn;
  return fn;
}

describe('ExpoPushClient', () => {
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
  });

  it('sends with the access token when there is one', async () => {
    const fetchFn = mockFetch(200, { data: [{ status: 'ok', id: 'a' }] });
    await new ExpoPushClient('secret-token').send([]);
    const [url, init] = fetchFn.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://exp.host/--/api/v2/push/send');
    expect((init.headers as Record<string, string>).Authorization).toBe(
      'Bearer secret-token',
    );
  });

  it('sends without one when unset', async () => {
    const fetchFn = mockFetch(200, { data: [] });
    await new ExpoPushClient(undefined).send([]);
    const [, init] = fetchFn.mock.calls[0] as [string, RequestInit];
    expect(
      (init.headers as Record<string, string>).Authorization,
    ).toBeUndefined();
  });

  it("reports Expo's error code, not the request", async () => {
    mockFetch(401, {
      errors: [{ code: 'UNAUTHORIZED', message: 'token required' }],
    });
    await expect(
      new ExpoPushClient(undefined).send([
        {
          to: 'ExponentPushToken[abc]',
          title: 't',
          body: 'b',
          data: {},
          sound: 'default',
          channelId: 'default',
          priority: 'high',
        },
      ]),
    ).rejects.toThrow(/^Expo push 401 UNAUTHORIZED$/);
  });

  it('fetches receipts by id', async () => {
    const fetchFn = mockFetch(200, { data: { a: { status: 'ok' } } });
    await expect(
      new ExpoPushClient(undefined).receipts(['a']),
    ).resolves.toEqual({ a: { status: 'ok' } });
    expect(
      JSON.parse(
        (fetchFn.mock.calls[0] as [string, RequestInit])[1].body as string,
      ),
    ).toEqual({ ids: ['a'] });
  });
});
