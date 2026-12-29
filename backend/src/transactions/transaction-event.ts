/**
 * The event contract for transaction and activity tracking: one shape for
 * every event, from the backend's business services, auth, the request
 * interceptor, system jobs and the apps. Published to Kafka (`nexshift.events`)
 * and stored in the `transactions` table. Bump SCHEMA_VERSION when a field
 * changes meaning.
 *
 * Privacy: ids and allowlisted fields only. Never names, emails, phone
 * numbers, free text (notes, reasons), tokens, codes, or request/response bodies.
 */

export const SCHEMA_VERSION = 1;

export type TransactionCategory = 'AUTH' | 'ACTIVITY' | 'BUSINESS' | 'SYSTEM';
export type TransactionSource = 'WEB' | 'MOBILE' | 'AI' | 'SYSTEM';
export type TransactionStatus = 'SUCCESS' | 'FAILURE';
export type TransactionPlatform = 'IOS' | 'ANDROID' | 'WEB';

/** Sign-in, sign-up and account events. `metadata.reportedBy` says whether the server verified it or the app reported it. */
export const AUTH_ACTIONS = [
  'USER_REGISTERED',
  'USER_LOGGED_IN',
  'USER_LOGGED_OUT',
  'SESSION_STARTED',
  'PASSWORD_RESET_REQUESTED',
  'PASSWORD_RESET_COMPLETED',
  'EMAIL_VERIFIED',
  'ACCOUNT_DELETED',
] as const;

/** Changes to the organization's data. Durable: written through the outbox with the change. */
export const BUSINESS_ACTIONS = [
  'ORGANIZATION_CREATED',
  'ORGANIZATION_OWNERSHIP_TRANSFERRED',
  'ORGANIZATION_DELETED',
  'LOCATION_CREATED',
  'LOCATION_UPDATED',
  'LOCATION_HOURS_UPDATED',
  'MEMBER_INVITED',
  'INVITE_ACCEPTED',
  'MEMBER_UPDATED',
  'MEMBER_REMOVED',
  'POSITION_CREATED',
  'POSITION_UPDATED',
  'POSITION_DELETED',
  'SCHEDULE_PUBLISHED',
  'SHIFT_CREATED',
  'SHIFT_UPDATED',
  'SHIFT_DELETED',
  'SHIFT_CANCELLED',
  'SHIFT_NO_SHOW_UPDATED',
  'SHIFT_ACCEPTED',
  'SHIFT_DECLINED',
  'SHIFT_REQUEST_CREATED',
  'SHIFT_SWAP_ACCEPTED',
  'SHIFT_SWAP_DECLINED',
  'SHIFT_REQUEST_APPROVED',
  'SHIFT_REQUEST_DENIED',
  'SHIFT_REQUEST_CANCELLED',
  'AVAILABILITY_UPDATED',
  'UNAVAILABLE_DATE_ADDED',
  'UNAVAILABLE_DATE_REMOVED',
  'PREFERENCES_UPDATED',
  'PROFILE_UPDATED',
  'ORGANIZATION_UPDATED',
] as const;

/** What people do in the apps. Best effort: batched, lost on a crash, not collected while Kafka is off. */
export const ACTIVITY_ACTIONS = [
  'APP_OPENED',
  'APP_FOREGROUNDED',
  'APP_BACKGROUNDED',
  'PAGE_VIEWED',
  'SCREEN_VIEWED',
  'TAB_SELECTED',
  'SCHEDULE_VIEWED',
  'SHIFT_DETAILS_VIEWED',
  'REQUESTS_VIEWED',
  'AVAILABILITY_VIEWED',
  'TEAM_VIEWED',
  'SETTINGS_VIEWED',
  'ORGANIZATION_SWITCHED',
  'LOCATION_SWITCHED',
  'FILTER_CHANGED',
  'THEME_CHANGED',
  'FEATURE_USED',
] as const;

/** Technical events: API requests (kept apart from business events so actions aren't counted twice), emails, pushes, jobs. */
export const SYSTEM_ACTIONS = [
  'API_REQUEST',
  'EMAIL_SENT',
  'EMAIL_SEND_FAILED',
  'PUSH_NOTIFICATION_SENT',
  'PUSH_NOTIFICATION_FAILED',
  'BACKGROUND_JOB_FAILED',
  // The AI assistant: one per chat and per proposed change decided. Counts,
  // durations, model and tool names only; never message text. The changes
  // themselves are the usual business events, marked source AI.
  'AI_CHAT_COMPLETED',
  'AI_CHAT_FAILED',
  'AI_ACTION_COMPLETED',
] as const;

export type TransactionAction =
  | (typeof AUTH_ACTIONS)[number]
  | (typeof BUSINESS_ACTIONS)[number]
  | (typeof ACTIVITY_ACTIONS)[number]
  | (typeof SYSTEM_ACTIONS)[number];

/** All the apps may send to POST /transactions/activity. Never business events. */
export const CLIENT_ACTIONS: ReadonlySet<string> = new Set([
  ...ACTIVITY_ACTIONS,
  'USER_LOGGED_OUT',
  'SESSION_STARTED',
]);

export const CATEGORY_OF: Record<TransactionAction, TransactionCategory> =
  Object.fromEntries([
    ...AUTH_ACTIONS.map((a) => [a, 'AUTH']),
    ...BUSINESS_ACTIONS.map((a) => [a, 'BUSINESS']),
    ...ACTIVITY_ACTIONS.map((a) => [a, 'ACTIVITY']),
    ...SYSTEM_ACTIONS.map((a) => [a, 'SYSTEM']),
  ]) as Record<TransactionAction, TransactionCategory>;

type JsonValue = string | number | boolean | null | JsonValue[] | JsonObject;
export type JsonObject = { [key: string]: JsonValue };

export interface TransactionEvent {
  eventId: string;
  schemaVersion: number;
  action: TransactionAction;
  category: TransactionCategory;
  status: TransactionStatus;
  /** When it happened, ISO 8601 UTC. */
  timestamp: string;

  /** Who did it. */
  userId?: string;
  /** Who it happened to, when someone else (the new shift assignee, the removed member). */
  targetUserId?: string;
  organizationId?: string;
  locationId?: string;
  /** The actor's role, when the code already knows it. */
  role?: string;

  entityType?: string;
  entityId?: string;

  /** The app's session (one per app launch or browser tab). Client events only. */
  sessionId?: string;
  /** The request it happened in (X-Request-Id), or an operation's id. */
  correlationId?: string;

  source: TransactionSource;
  platform?: TransactionPlatform;
  appVersion?: string;
  osVersion?: string;
  timezone?: string;

  previousState?: JsonObject | null;
  newState?: JsonObject | null;
  metadata?: JsonObject;

  durationMs?: number;
  errorCode?: string;
}

/**
 * What callers give TransactionsService. The id, schema version, time and
 * category are filled in centrally, and the actor, source, platform, app
 * version and correlation id from the current request when not given.
 * `eventId` and `timestamp` may be passed only for a deterministic id that
 * makes a repeated event collapse into one (a sign-in seen on several syncs).
 */
export type CreateTransactionEvent = Omit<
  TransactionEvent,
  'eventId' | 'schemaVersion' | 'timestamp' | 'category' | 'source' | 'status'
> & {
  eventId?: string;
  timestamp?: string;
  source?: TransactionSource;
  /** Defaults to SUCCESS. */
  status?: TransactionStatus;
};

/**
 * A JSON-safe copy of an object built by our own code: Dates become ISO
 * strings, undefined is dropped. Not an allowlist: callers pick the fields.
 */
export function toJson(
  value: Record<string, unknown> | null | undefined,
): JsonObject | undefined {
  if (!value) return undefined;
  return JSON.parse(JSON.stringify(value)) as JsonObject;
}

/** The fields whose values differ between two snapshots, for `metadata.changedFields`. */
export function changedFields(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
): string[] {
  const norm = (v: unknown) => (v instanceof Date ? v.toISOString() : v);
  return Object.keys(after).filter(
    (k) => JSON.stringify(norm(before[k])) !== JSON.stringify(norm(after[k])),
  );
}
