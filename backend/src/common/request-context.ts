import { AsyncLocalStorage } from 'async_hooks';
import { randomUUID } from 'crypto';
import type { IncomingHttpHeaders } from 'http';

/**
 * Who made the current request, carried through everything it calls (Nest
 * services, Prisma, emails, pushes) without passing it along by hand. The
 * logger adds `requestId` to every line written while it's set, so one
 * request's lines can be found together in Better Stack.
 */
export interface RequestContext {
  /** The client's `X-Request-Id` when it sent a sane one, otherwise a new UUID. Sent back in the response. */
  requestId: string;
  /**
   * `web`, `ios` or `android` from the apps' `X-Client` header. Older app
   * builds don't send it: `mobile` or `browser` is then a guess from the
   * User-Agent, and `other` is anything else (curl, health checks).
   */
  client: Client;
  /** The app's version from `X-Client-Version`, when sent. */
  clientVersion?: string;
  /**
   * Our user id, set by AuthGuard once the token is verified (never from a
   * header). Unset on public routes and before the first sync.
   */
  userId?: string;
  /**
   * Set while the AI assistant runs a change the person confirmed, so the
   * business events it causes are marked source AI. Never from a header.
   */
  via?: 'ai';
}

export type Client = 'web' | 'ios' | 'android' | 'mobile' | 'browser' | 'other';

const storage = new AsyncLocalStorage<RequestContext>();

/** The current request's context, or undefined outside a request (startup, scheduled jobs). */
export const currentRequest = (): RequestContext | undefined =>
  storage.getStore();

export const runWithRequest = <T>(ctx: RequestContext, fn: () => T): T =>
  storage.run(ctx, fn);

// Header values reach the logs, so only short, plain values are accepted.
const REQUEST_ID = /^[A-Za-z0-9-]{8,64}$/;
const VERSION = /^[0-9A-Za-z.+-]{1,32}$/;
const DECLARED = new Set<Client>(['web', 'ios', 'android']);

const header = (h: IncomingHttpHeaders, name: string): string | undefined => {
  const v = h[name];
  return (Array.isArray(v) ? v[0] : v)?.trim() || undefined;
};

/** Reads the context from a request's headers. Never trusts them for anything but logging. */
export function contextFromHeaders(h: IncomingHttpHeaders): RequestContext {
  const id = header(h, 'x-request-id');
  const declared = header(h, 'x-client')?.toLowerCase() as Client | undefined;
  const version = header(h, 'x-client-version');
  return {
    requestId: id && REQUEST_ID.test(id) ? id : randomUUID(),
    client:
      declared && DECLARED.has(declared)
        ? declared
        : guessClient(header(h, 'user-agent') ?? ''),
    ...(version && VERSION.test(version) ? { clientVersion: version } : {}),
  };
}

/** For clients that don't say what they are; the User-Agent itself is never logged. */
function guessClient(ua: string): Client {
  if (/okhttp|Expo|CFNetwork|Darwin/i.test(ua)) return 'mobile';
  if (/Mozilla/i.test(ua)) return 'browser';
  return 'other';
}
