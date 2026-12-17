import { Injectable, Logger, type NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import type { AuthedRequest } from '../auth/authed-request';
import { contextFromHeaders, runWithRequest } from './request-context';

/**
 * Gives each request its id and client (see request-context.ts), returns the
 * id as `X-Request-Id`, and runs the rest of the request with them so every
 * log line it causes carries the id. When it finishes, logs one line: method,
 * route, status, time taken, who (user id) in which org, and the client.
 *
 * In production the line is a JSON object Better Stack can filter on
 * (`message.client = 'ios'`); locally it's text. The route is Express's
 * pattern (`/invites/:token`), not the real URL, so ids and invite tokens in
 * paths and query strings never reach the logs. Bodies and headers (beyond the
 * checked client headers) are never logged. 5xx log as errors, 4xx as warnings.
 */
@Injectable()
export class RequestLoggerMiddleware implements NestMiddleware {
  private readonly logger = new Logger('HTTP');
  private readonly json = process.env.NODE_ENV === 'production';

  use(req: Request, res: Response, next: NextFunction) {
    if (req.method === 'OPTIONS') return next(); // CORS preflights are noise
    const ctx = contextFromHeaders(req.headers);
    res.setHeader('X-Request-Id', ctx.requestId);
    const started = process.hrtime.bigint();

    res.on('finish', () =>
      runWithRequest(ctx, () => {
        const authed = req as AuthedRequest;
        const route = (req.route as { path?: string } | undefined)?.path;
        const params = req.params as Record<string, string | undefined>;
        const entry = {
          event: 'http_request',
          method: req.method,
          route: route ? `${req.baseUrl}${route}` : 'unmatched',
          status: res.statusCode,
          ms: Math.round(Number(process.hrtime.bigint() - started) / 1e6),
          ...(authed.user ? { userId: authed.user.id } : {}),
          ...(params.orgId ? { orgId: params.orgId } : {}),
          client: ctx.client,
          ...(ctx.clientVersion ? { clientVersion: ctx.clientVersion } : {}),
        };
        const line = this.json ? entry : toText(entry);
        if (res.statusCode >= 500) this.logger.error(line);
        else if (res.statusCode >= 400) this.logger.warn(line);
        else this.logger.log(line);
      }),
    );

    runWithRequest(ctx, next);
  }
}

/** `GET /auth/me status=200 ms=12 user=… org=… client=ios@1.0.0`, as before, for local logs. */
function toText(e: {
  method: string;
  route: string;
  status: number;
  ms: number;
  userId?: string;
  orgId?: string;
  client: string;
  clientVersion?: string;
}): string {
  return [
    `${e.method} ${e.route}`,
    `status=${e.status}`,
    `ms=${e.ms}`,
    e.userId ? `user=${e.userId}` : null,
    e.orgId ? `org=${e.orgId}` : null,
    `client=${e.client}${e.clientVersion ? `@${e.clientVersion}` : ''}`,
  ]
    .filter(Boolean)
    .join(' ');
}
