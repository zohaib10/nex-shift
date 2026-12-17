import {
  HttpException,
  Injectable,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import { HTTP_CODE_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { performance } from 'perf_hooks';
import { tap, type Observable } from 'rxjs';
import { TransactionsService } from './transactions.service';

/** Reads aren't actions: only requests that change something are recorded. */
const READS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Changes not worth an event each: the analytics ingestion itself, push
 * device registration, and the profile sync every app open repeats.
 */
const SKIP = new Set([
  'POST /transactions/activity',
  'PUT /auth/me/push-devices',
  'DELETE /auth/me/push-devices',
  'POST /auth/sync',
]);

/**
 * One API_REQUEST event (category SYSTEM) per API call that changes
 * something (POST, PUT, PATCH, DELETE; reads are skipped): method, route
 * pattern, status, time, the verified user, the org and location in the URL,
 * and the client. Kept apart from business events (SHIFT_CREATED…), so an
 * action isn't counted twice. Queued with record(): never waits, never
 * touches the database, never changes the response or swallows an error, and
 * does nothing while Kafka is off. Requests refused before this runs (bad
 * token, not verified) aren't seen here.
 */
@Injectable()
export class RequestTrackingInterceptor implements NestInterceptor {
  constructor(
    private readonly events: TransactionsService,
    private readonly reflector: Reflector,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (!this.events.collecting() || context.getType() !== 'http') {
      return next.handle();
    }
    const req = context.switchToHttp().getRequest<Request>();
    if (READS.has(req.method)) return next.handle();
    const pattern = (req.route as { path?: string } | undefined)?.path;
    const route = pattern ? `${req.baseUrl}${pattern}` : 'unmatched';
    if (SKIP.has(`${req.method} ${route}`)) return next.handle();

    const started = performance.now();
    const params = req.params as Record<string, string | undefined>;
    const okStatus =
      this.reflector.get<number>(HTTP_CODE_METADATA, context.getHandler()) ??
      (req.method === 'POST' ? 201 : 200);
    let done = false;
    const emit = (status: number, errorCode?: string) => {
      if (done) return;
      done = true;
      this.events.record({
        action: 'API_REQUEST',
        status: status < 400 ? 'SUCCESS' : 'FAILURE',
        organizationId: params.orgId,
        locationId: params.locationId,
        durationMs: Math.round(performance.now() - started),
        errorCode,
        metadata: { method: req.method, route, httpStatus: status },
      });
    };

    return next.handle().pipe(
      tap({
        next: () => emit(okStatus),
        complete: () => emit(okStatus),
        error: (err: unknown) => {
          const status = err instanceof HttpException ? err.getStatus() : 500;
          emit(status, errorCodeOf(err, status));
        },
      }),
    );
  }
}

/** A short machine-readable code: the API's own `code` (REAUTH_REQUIRED…) or HTTP_<status>. Never the message. */
function errorCodeOf(err: unknown, status: number): string {
  if (err instanceof HttpException) {
    const body = err.getResponse();
    const code =
      body && typeof body === 'object'
        ? (body as { code?: unknown }).code
        : undefined;
    if (typeof code === 'string' && /^[A-Z_]{2,60}$/.test(code)) return code;
  }
  return `HTTP_${status}`;
}
