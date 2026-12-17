import { EventEmitter } from 'events';
import { Logger } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { RequestLoggerMiddleware } from './request-logger.middleware';
import { currentRequest } from './request-context';

function fakeRes(status = 200) {
  const res = new EventEmitter() as EventEmitter & {
    statusCode: number;
    headers: Record<string, string>;
    setHeader: (k: string, v: string) => void;
  };
  res.statusCode = status;
  res.headers = {};
  res.setHeader = (k, v) => {
    res.headers[k] = v;
  };
  return res;
}

function fakeReq(headers: Record<string, string>, extra: object = {}) {
  return {
    method: 'PUT',
    baseUrl: '/auth',
    headers,
    params: {},
    ...extra,
  } as unknown as Request;
}

describe('RequestLoggerMiddleware', () => {
  const env = process.env.NODE_ENV;
  afterEach(() => {
    process.env.NODE_ENV = env;
    jest.restoreAllMocks();
  });

  function run(
    headers: Record<string, string>,
    status = 200,
    extra: object = {},
  ) {
    const log = jest.spyOn(Logger.prototype, 'log').mockImplementation();
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    const res = fakeRes(status);
    const req = fakeReq(headers, extra);
    let seenInside: unknown;
    const next: NextFunction = () => {
      seenInside = currentRequest();
      (req as unknown as { route: { path: string } }).route = {
        path: '/me/push-devices',
      };
      (req as unknown as { user: { id: string } }).user = { id: 'user-1' };
    };
    new RequestLoggerMiddleware().use(req, res as unknown as Response, next);
    res.emit('finish');
    return { res, log, warn, seenInside };
  }

  it('returns the id, runs the request with it, and logs a structured line in production', () => {
    process.env.NODE_ENV = 'production';
    const { res, log, seenInside } = run({
      'x-request-id': 'abcdef12-3456-7890-abcd-ef1234567890',
      'x-client': 'android',
      'x-client-version': '1.2.0',
    });
    expect(res.headers['X-Request-Id']).toBe(
      'abcdef12-3456-7890-abcd-ef1234567890',
    );
    expect(seenInside).toMatchObject({
      requestId: 'abcdef12-3456-7890-abcd-ef1234567890',
      client: 'android',
    });
    expect(log).toHaveBeenCalledWith({
      event: 'http_request',
      method: 'PUT',
      route: '/auth/me/push-devices',
      status: 200,
      ms: expect.any(Number) as number,
      userId: 'user-1',
      client: 'android',
      clientVersion: '1.2.0',
    });
  });

  it('logs text locally, and 4xx as warnings', () => {
    process.env.NODE_ENV = 'development';
    const { warn } = run({ 'x-client': 'web' }, 404);
    expect(warn).toHaveBeenCalledWith(
      expect.stringMatching(
        /^PUT \/auth\/me\/push-devices status=404 ms=\d+ user=user-1 client=web$/,
      ),
    );
  });

  it('skips CORS preflights', () => {
    const log = jest.spyOn(Logger.prototype, 'log').mockImplementation();
    const res = fakeRes();
    const next = jest.fn();
    new RequestLoggerMiddleware().use(
      fakeReq({}, { method: 'OPTIONS' }),
      res as unknown as Response,
      next,
    );
    res.emit('finish');
    expect(next).toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
    expect(res.headers).toEqual({});
  });
});
