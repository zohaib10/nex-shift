import { ForbiddenException, HttpException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { toAiHttpException } from './ai-errors';

/** Shaped like the AI SDK's errors (ESM-only, so not importable under Jest). */
function sdkError(name: string, fields: Record<string, unknown> = {}) {
  return Object.assign(new Error('provider said something internal'), {
    name: `AI_${name}`,
    url: 'https://api.groq.com/secret-path',
    requestBodyValues: { system: 'the prompt' },
    ...fields,
  });
}
const apiError = (statusCode: number) =>
  sdkError('APICallError', { statusCode });

const body = (e: HttpException) =>
  e.getResponse() as { code: string; message: string };

describe('toAiHttpException', () => {
  it('passes our own HttpExceptions through', () => {
    const e = new ForbiddenException(
      'Only managers of this location can do this',
    );
    expect(toAiHttpException(e)).toEqual({ exception: e, failure: null });
  });

  it('maps provider rate limits to a busy message', () => {
    const { exception, failure } = toAiHttpException(apiError(429));
    expect(exception.getStatus()).toBe(503);
    expect(body(exception).code).toBe('AI_BUSY');
    expect(failure).toBe('provider_rate_limited');
  });

  it('maps outages and bad keys to unavailable, without provider details', () => {
    for (const status of [500, 503, 401]) {
      const { exception } = toAiHttpException(apiError(status));
      expect(body(exception).code).toBe('AI_UNAVAILABLE');
      expect(JSON.stringify(exception.getResponse())).not.toMatch(
        /groq|prompt|internal/i,
      );
    }
    expect(toAiHttpException(apiError(401)).failure).toBe('provider_rejected');
  });

  it('unwraps retry errors', () => {
    const e = sdkError('RetryError', { lastError: apiError(429) });
    expect(body(toAiHttpException(e).exception).code).toBe('AI_BUSY');
  });

  it('maps timeouts to 504', () => {
    const e = new DOMException('signal timed out', 'TimeoutError');
    const { exception, failure } = toAiHttpException(e);
    expect(exception.getStatus()).toBe(504);
    expect(failure).toBe('timeout');
  });

  it('maps malformed model output to 502', () => {
    const { exception } = toAiHttpException(sdkError('InvalidToolInputError'));
    expect(body(exception).code).toBe('AI_INVALID_RESPONSE');
    expect(toAiHttpException(apiError(400)).exception.getStatus()).toBe(502);
  });

  it('maps empty model output to 502', () => {
    const { exception } = toAiHttpException(
      sdkError('NoContentGeneratedError'),
    );
    expect(exception.getStatus()).toBe(502);
  });

  it('maps a vanished conversation to 404 and other database errors to 500', () => {
    const fk = new Prisma.PrismaClientKnownRequestError('fk', {
      code: 'P2003',
      clientVersion: '5',
    });
    expect(body(toAiHttpException(fk).exception).code).toBe(
      'AI_CONVERSATION_GONE',
    );
    const other = new Prisma.PrismaClientKnownRequestError('x', {
      code: 'P2034',
      clientVersion: '5',
    });
    expect(toAiHttpException(other)).toMatchObject({ failure: 'database' });
    expect(toAiHttpException(other).exception.getStatus()).toBe(500);
  });

  it('hides unknown errors', () => {
    const { exception } = toAiHttpException(
      new Error('connect ECONNREFUSED 10.0.0.1'),
    );
    expect(exception.getStatus()).toBe(500);
    expect(JSON.stringify(exception.getResponse())).not.toContain('10.0.0.1');
  });
});
