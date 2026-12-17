import { AppLogger } from './app-logger';
import { runWithRequest } from './request-context';

/** Every line the logger writes, parsed. */
function capture(json: boolean) {
  const lines: string[] = [];
  jest
    .spyOn(process.stdout, 'write')
    .mockImplementation((chunk: string | Uint8Array) => {
      lines.push(String(chunk));
      return true;
    });
  return { logger: new AppLogger({ json, colors: false }), lines };
}

describe('AppLogger', () => {
  afterEach(() => jest.restoreAllMocks());

  it("adds the request's id to JSON lines written during it", () => {
    const { logger, lines } = capture(true);
    runWithRequest({ requestId: 'req-12345678-abcd', client: 'ios' }, () =>
      logger.log('push: sent', 'PushService'),
    );
    logger.log('startup', 'Main');
    const [inRequest, outside] = lines.map(
      (l) => JSON.parse(l) as Record<string, unknown>,
    );
    expect(inRequest).toMatchObject({
      message: 'push: sent',
      context: 'PushService',
      requestId: 'req-12345678-abcd',
    });
    expect(outside).not.toHaveProperty('requestId');
  });

  it('tags local text lines with the short id', () => {
    const { logger, lines } = capture(false);
    runWithRequest({ requestId: 'abcdef1234567890', client: 'web' }, () =>
      logger.log('hello', 'Test'),
    );
    expect(lines[0]).toContain('[Test] [req abcdef12] hello');
  });
});
