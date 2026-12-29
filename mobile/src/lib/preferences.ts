// Push categories copied from web/src/lib/preferences.ts (which mirrors
// backend/src/auth/preferences.ts) — keep them in step.

export const PUSH_CATEGORIES = ["schedule", "requests", "manager"] as const;
export type PushCategory = (typeof PUSH_CATEGORIES)[number];

/** How each category reads in Me → Notifications. */
export const PUSH_CATEGORY_INFO: Record<PushCategory, { label: string; hint: string; managersOnly?: boolean }> = {
  schedule: { label: "My schedule", hint: "Published schedules, new shifts, changes and cancellations" },
  requests: { label: "Requests and swaps", hint: "Request updates, approvals and shift swap activity" },
  manager: { label: "Manager alerts", hint: "New requests, declined shifts and shifts needing cover", managersOnly: true },
};

/**
 * What a new person told Nia they'll use NexShift for (users.niaOnboarding).
 * Copied from web/src/lib/preferences.ts.
 */
export const NIA_ONBOARDING = ["manage", "join", "explore"] as const;
export type NiaOnboarding = (typeof NIA_ONBOARDING)[number];
