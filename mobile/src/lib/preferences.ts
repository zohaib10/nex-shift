// Push categories copied from web/src/lib/preferences.ts (which mirrors
// backend/src/auth/preferences.ts) — keep them in step.

export const PUSH_CATEGORIES = ["schedule", "requests", "manager"] as const;
export type PushCategory = (typeof PUSH_CATEGORIES)[number];

/** How each category reads in Me → Notifications. */
export const PUSH_CATEGORY_INFO: Record<PushCategory, { label: string; hint: string; managersOnly?: boolean }> = {
  schedule: { label: "My schedule", hint: "New schedules, and shifts added, changed or cancelled." },
  requests: { label: "Requests and swaps", hint: "Answers to your requests, and coworkers asking to swap." },
  manager: { label: "Manager alerts", hint: "Requests to approve and shifts that need cover.", managersOnly: true },
};
