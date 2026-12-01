/**
 * Per-user display preferences. Mirrored in web/src/lib/preferences.ts.
 *
 * Dashboard cards a user can hide:
 *   teamInvites          — recent invites on the admin/manager dashboard
 *   availabilityReminder — "Set your availability" until they have; admins
 *                          and managers can hide it (staff can't), owners
 *                          never see it
 *   locationHoursReminder — admins: locations without opening hours
 *   positionsReminder     — admins: workers without a position
 */
export const DASHBOARD_CARDS = [
  'teamInvites',
  'availabilityReminder',
  'locationHoursReminder',
  'positionsReminder',
] as const;
export type DashboardCard = (typeof DASHBOARD_CARDS)[number];
