// Mirrors web/src/lib/analytics.ts (the queue and its rules); the app's
// events and lifecycle differ. Action names mirror
// backend/src/transactions/transaction-event.ts (CLIENT_ACTIONS).
import { Platform } from "react-native";
import * as Crypto from "expo-crypto";
import api from "./api";

/**
 * Product analytics: a few meaningful actions (screens opened, app opened
 * or backgrounded, organization switched, signed out…), batched to POST
 * /transactions/activity. Never blocks the UI: track() only queues; a
 * bounded queue (oldest dropped) is flushed every 10 s, at 20 events, and
 * when the app goes to the background. The server decides who and which org
 * is allowed and adds the platform and version from the request headers.
 * If the server says tracking is off (`collected: false`), the app stops
 * sending until it's next launched.
 */
export type ActivityAction =
  | "APP_OPENED"
  | "APP_FOREGROUNDED"
  | "APP_BACKGROUNDED"
  | "SCREEN_VIEWED"
  | "TAB_SELECTED"
  | "SCHEDULE_VIEWED"
  | "SHIFT_DETAILS_VIEWED"
  | "REQUESTS_VIEWED"
  | "AVAILABILITY_VIEWED"
  | "TEAM_VIEWED"
  | "SETTINGS_VIEWED"
  | "ORGANIZATION_SWITCHED"
  | "LOCATION_SWITCHED"
  | "FILTER_CHANGED"
  | "THEME_CHANGED"
  | "FEATURE_USED"
  | "SESSION_STARTED"
  | "USER_LOGGED_OUT";

type Metadata = Record<string, string | number | boolean | undefined>;
interface QueuedEvent {
  eventId: string;
  action: ActivityAction;
  timestamp: string;
  sessionId: string;
  timezone?: string;
  osVersion: string;
  organizationId?: string;
  locationId?: string;
  metadata?: Metadata;
}

const MAX_QUEUE = 100;
const FLUSH_AT = 20;
const FLUSH_MS = 10_000;
const BATCH = 50;

/** One session per app launch (and per sign-in). */
let session = Crypto.randomUUID();
let sessionAnnounced = false;
let queue: QueuedEvent[] = [];
let timer: ReturnType<typeof setInterval> | undefined;
let flushing = false;
let off = false;

const OS_VERSION = `${Platform.OS} ${String(Platform.Version)}`.slice(0, 32);
const timezone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
};

function event(action: ActivityAction, data: { organizationId?: string | null; locationId?: string | null; metadata?: Metadata }): QueuedEvent {
  return {
    eventId: Crypto.randomUUID(),
    action,
    timestamp: new Date().toISOString(),
    sessionId: session,
    timezone: timezone(),
    osVersion: OS_VERSION,
    organizationId: data.organizationId ?? undefined,
    locationId: data.locationId ?? undefined,
    metadata: data.metadata,
  };
}

/** Queue an event. Cheap and synchronous; never throws. Only call it while someone is signed in. */
export function track(
  action: ActivityAction,
  data: { organizationId?: string | null; locationId?: string | null; metadata?: Metadata } = {}
) {
  if (off) return;
  try {
    if (!sessionAnnounced) {
      sessionAnnounced = true;
      queue.push(event("SESSION_STARTED", {}));
    }
    queue.push(event(action, data));
    if (queue.length > MAX_QUEUE) queue = queue.slice(-MAX_QUEUE);
    timer ??= setInterval(() => void flushAnalytics(), FLUSH_MS);
    if (queue.length >= FLUSH_AT) void flushAnalytics();
  } catch {
    // Analytics never breaks the app.
  }
}

/** Send what's queued. A network or server error keeps the events for the next try; a refused batch is dropped. */
export async function flushAnalytics(): Promise<void> {
  if (off || flushing || queue.length === 0) return;
  flushing = true;
  const batch = queue.slice(0, BATCH);
  try {
    const { data } = await api.post<{ collected?: boolean }>("/transactions/activity", { events: batch }, { timeout: 5000 });
    queue = queue.slice(batch.length);
    if (data?.collected === false) {
      off = true;
      queue = [];
      clearInterval(timer);
    }
  } catch (err) {
    const status = (err as { response?: { status?: number } }).response?.status;
    // 4xx (invalid, too many, signed out): these won't succeed later either.
    if (status && status >= 400 && status < 500) queue = queue.slice(batch.length);
  } finally {
    flushing = false;
  }
}

/** On sign-out or a session ending: forget what's queued and start a new session, so nothing is sent as the next person. */
export function resetAnalytics() {
  queue = [];
  session = Crypto.randomUUID();
  sessionAnnounced = false;
}

/** The event for a route: the specific *_VIEWED where there is one, else SCREEN_VIEWED. */
export function screenAction(path: string): ActivityAction {
  if (path.startsWith("/schedule")) return "SCHEDULE_VIEWED";
  if (path.startsWith("/requests")) return "REQUESTS_VIEWED";
  if (path.startsWith("/availability")) return "AVAILABILITY_VIEWED";
  if (path.startsWith("/team")) return "TEAM_VIEWED";
  if (path.startsWith("/me") || path.startsWith("/settings")) return "SETTINGS_VIEWED";
  return "SCREEN_VIEWED";
}

/** A route with ids replaced, e.g. /locations/:id, so screens group together. */
export function screenName(path: string): string {
  return (path.replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/gi, ":id") || "/").slice(0, 80);
}
