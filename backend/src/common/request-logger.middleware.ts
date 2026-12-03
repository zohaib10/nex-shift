import { Injectable, Logger, type NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import type { AuthedRequest } from '../auth/authed-request';

/**
 * One line per request when it finishes: method, route, status, time taken,
 * and who (user id) in which org. The route is Express's pattern
 * (`/invites/:token`), not the real URL, so ids and invite tokens in paths
 * and query strings never reach the logs. Bodies and headers are never logged.
 * 5xx log as errors, 4xx as warnings.
 */
@Injectable()
export class RequestLoggerMiddleware implements NestMiddleware {
  private readonly logger = new Logger('HTTP');

  use(req: Request, res: Response, next: NextFunction) {
    if (req.method === 'OPTIONS') return next(); // CORS preflights are noise
    const started = process.hrtime.bigint();
    res.on('finish', () => {
      const ms = Number(process.hrtime.bigint() - started) / 1e6;
      const authed = req as AuthedRequest;
      const route = (req.route as { path?: string } | undefined)?.path;
      const params = req.params as Record<string, string | undefined>;
      const parts = [
        `${req.method} ${route ? `${req.baseUrl}${route}` : 'unmatched'}`,
        `status=${res.statusCode}`,
        `ms=${ms.toFixed(0)}`,
        authed.user ? `user=${authed.user.id}` : null,
        params.orgId ? `org=${params.orgId}` : null,
        clientOf(req),
      ];
      const line = parts.filter(Boolean).join(' ');
      if (res.statusCode >= 500) this.logger.error(line);
      else if (res.statusCode >= 400) this.logger.warn(line);
      else this.logger.log(line);
    });
    next();
  }
}

/** Web browser, the mobile app, or something else; from the User-Agent, without logging it whole. */
function clientOf(req: Request): string {
  const ua = req.headers['user-agent'] ?? '';
  if (/okhttp|Expo|CFNetwork|Darwin/i.test(ua)) return 'client=mobile';
  if (/Mozilla/i.test(ua)) return 'client=web';
  return 'client=other';
}
