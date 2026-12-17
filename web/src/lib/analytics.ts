import api from "./api";

/**
 * Product analytics: a few meaningful actions (pages viewed, organization
 * switched, signed out…), batched to POST /transactions/activity. Never
 * blocks the UI: track() only queues; a bounded queue (oldest dropped) is
 * flushed every 10 s, at 20 events, and when the tab is hidden. The server
 * decides who and which org is allowed; this only sends ids and allowlisted
 * metadata (see backend/src/transactions/activity.ts). If the server says
 * tracking is off (`collected: false`), this tab stops sending.
 *
 * The action names mirror backend/src/transactions/transaction-event.ts
 * (CLIENT_ACTIONS); change both together.
 */
export type ActivityAction =
  | "PAGE_VIEWED"
  | "SCHEDULE_VIEWED"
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
  sessionId?: string;
  timezone?: string;
  organizationId?: string;
  locationId?: string;
  metadata?: Metadata;
}

const MAX_QUEUE = 100;
const FLUSH_AT = 20;
const FLUSH_MS = 10_000;
const BATCH = 50;
const SESSION_KEY = "nexshift.analyticsSession";

let queue: QueuedEvent[] = [];
let timer: ReturnType<typeof setInterval> | undefined;
let flushing = false;
let off = false;

const uuid = () =>
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) =>
        (Number(c) ^ (Math.random() * 16) >> (Number(c) / 4)).toString(16)
      );

/** This tab's session: one per tab, kept across reloads. Starting one records SESSION_STARTED. */
function sessionId(): string | undefined {
  try {
    let id = sessionStorage.getItem(SESSION_KEY);
    if (!id) {
      id = uuid();
      sessionStorage.setItem(SESSION_KEY, id);
      queue.push(event("SESSION_STARTED", {}, id));
    }
    return id;
  } catch {
    return undefined;
  }
}

function event(action: ActivityAction, data: { organizationId?: string | null; locationId?: string | null; metadata?: Metadata }, session?: string): QueuedEvent {
  return {
    eventId: uuid(),
    action,
    timestamp: new Date().toISOString(),
    sessionId: session,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    organizationId: data.organizationId ?? undefined,
    locationId: data.locationId ?? undefined,
    metadata: data.metadata,
  };
}

/** Queue an event. Cheap and synchronous; never throws. */
export function track(
  action: ActivityAction,
  data: { organizationId?: string | null; locationId?: string | null; metadata?: Metadata } = {}
) {
  if (off || typeof window === "undefined") return;
  try {
    queue.push(event(action, data, sessionId()));
    if (queue.length > MAX_QUEUE) queue = queue.slice(-MAX_QUEUE);
    if (!timer) {
      timer = setInterval(() => void flushAnalytics(), FLUSH_MS);
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "hidden") void flushAnalytics();
      });
    }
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
    }
  } catch (err) {
    const status = (err as { response?: { status?: number } }).response?.status;
    // 4xx (invalid, too many, signed out): these won't succeed later either.
    if (status && status >= 400 && status < 500) queue = queue.slice(batch.length);
  } finally {
    flushing = false;
  }
}

/** On sign-out: forget what's queued and the session, so nothing is sent as the next person. */
export function resetAnalytics() {
  queue = [];
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore
  }
}

/** The event for a dashboard path: the specific *_VIEWED where there is one, else PAGE_VIEWED. */
export function pageAction(path: string): ActivityAction {
  if (path.startsWith("/dashboard/schedule")) return "SCHEDULE_VIEWED";
  if (path.startsWith("/dashboard/requests")) return "REQUESTS_VIEWED";
  if (path.startsWith("/dashboard/availability")) return "AVAILABILITY_VIEWED";
  if (path.startsWith("/dashboard/team")) return "TEAM_VIEWED";
  if (path.startsWith("/dashboard/settings") || path.startsWith("/dashboard/profile")) return "SETTINGS_VIEWED";
  return "PAGE_VIEWED";
}
