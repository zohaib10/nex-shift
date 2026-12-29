/**
 * Per-user preferences. Mirrored in web/src/lib/preferences.ts (and the push
 * categories in mobile/src/lib/preferences.ts).
 *
 * Dashboard cards a user can hide:
 *   teamInvites          — recent invites on the admin/manager dashboard
 *   availabilityReminder — "Set your availability" until they have; admins
 *                          and managers can hide it (staff can't), owners
 *                          never see it
 *   locationHoursReminder — admins: locations without opening hours
 *   positionsReminder     — admins: workers without a position
 *   assistantGuide        — the assistant's setup guide (onboarding steps
 *                           and the mascot's suggestions); hiding it is
 *                           "dismiss", showing it again is "resume"
 */
export const DASHBOARD_CARDS = [
  'teamInvites',
  'availabilityReminder',
  'locationHoursReminder',
  'positionsReminder',
  'assistantGuide',
] as const;
export type DashboardCard = (typeof DASHBOARD_CARDS)[number];

/**
 * Push notification categories a user can turn off (users.mutedPushCategories):
 *   schedule — their own shifts: a published schedule, a shift added,
 *              changed, cancelled or taken off them
 *   requests — their requests and swaps: answered, a coworker asking to
 *              swap, a coworker agreeing to their swap
 *   manager  — for managers and admins: requests to approve, declined
 *              shifts, shifts left open
 * Emails are unaffected.
 */
export const PUSH_CATEGORIES = ['schedule', 'requests', 'manager'] as const;
export type PushCategory = (typeof PUSH_CATEGORIES)[number];

/**
 * What a new person told Nia (the assistant) they'll use NexShift for, on
 * the welcome screen (users.niaOnboarding): manage a team (the owner's setup
 * guide), join a team (the invitation and employee guide), or explore on
 * their own (no guide). Null: not asked yet, so the welcome shows. Mirrored
 * in web/src/lib/preferences.ts and mobile/src/lib/preferences.ts.
 */
export const NIA_ONBOARDING = ['manage', 'join', 'explore'] as const;
export type NiaOnboarding = (typeof NIA_ONBOARDING)[number];
