import { audit } from './audit-log';
import {
  contextFromHeaders,
  currentRequest,
  runWithRequest,
} from './request-context';

const UUID = /^[0-9a-f-]{36}$/;

describe('contextFromHeaders', () => {
  it("keeps a client's request id, client and version", () => {
    expect(
      contextFromHeaders({
        'x-request-id': '3f1c9a2e-7b6d-4a1e-9c2f-0d8e5b4a3c21',
        'x-client': 'iOS',
        'x-client-version': '1.0.0',
      }),
    ).toEqual({
      requestId: '3f1c9a2e-7b6d-4a1e-9c2f-0d8e5b4a3c21',
      client: 'ios',
      clientVersion: '1.0.0',
    });
  });

  it('makes a new id when none, or a malformed one, is sent', () => {
    expect(contextFromHeaders({}).requestId).toMatch(UUID);
    const injected = contextFromHeaders({
      'x-request-id': 'abc"} {"level":"error',
    });
    expect(injected.requestId).toMatch(UUID);
    expect(contextFromHeaders({ 'x-request-id': 'short' }).requestId).toMatch(
      UUID,
    );
  });

  it('drops a version that is not a plain short value', () => {
    expect(
      contextFromHeaders({ 'x-client': 'web', 'x-client-version': 'a b' }),
    ).not.toHaveProperty('clientVersion');
    expect(
      contextFromHeaders({ 'x-client-version': 'x'.repeat(33) }),
    ).not.toHaveProperty('clientVersion');
  });

  it("guesses from the User-Agent when the client doesn't say, and never accepts other names", () => {
    const ua = (ua: string, client?: string) =>
      contextFromHeaders({
        'user-agent': ua,
        ...(client ? { 'x-client': client } : {}),
      }).client;
    expect(ua('NexShift/1 CFNetwork/1568 Darwin/24.1.0')).toBe('mobile');
    expect(ua('okhttp/4.12.0')).toBe('mobile');
    expect(ua('Mozilla/5.0 (Macintosh)')).toBe('browser');
    expect(ua('curl/8.4.0')).toBe('other');
    expect(ua('curl/8.4.0', 'admin-console')).toBe('other');
  });
});

describe('runWithRequest', () => {
  it('carries the context across awaits, and only inside the run', async () => {
    const ctx = { requestId: 'req-12345678', client: 'web' as const };
    expect(currentRequest()).toBeUndefined();
    await runWithRequest(ctx, async () => {
      await new Promise((r) => setTimeout(r, 1));
      expect(currentRequest()).toBe(ctx);
    });
    expect(currentRequest()).toBeUndefined();
  });
});

describe('audit inside a request', () => {
  it('records the request id and client beside the correlation id', () => {
    const logger = { log: jest.fn(), warn: jest.fn(), error: jest.fn() };
    runWithRequest({ requestId: 'req-12345678', client: 'ios' }, () =>
      audit(logger as never, {
        event: 'organization.deleted',
        correlationId: 'c-1',
        userId: 'u-1',
      }),
    );
    expect(logger.log).toHaveBeenCalledWith(
      expect.objectContaining({
        correlationId: 'c-1',
        requestId: 'req-12345678',
        client: 'ios',
      }),
    );
  });
});
