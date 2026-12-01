// Mirrors backend/src/auth/preferences.ts.

export type DashboardCard = "teamInvites" | "availabilityReminder" | "locationHoursReminder" | "positionsReminder";

export const DASHBOARD_CARD_INFO: Record<DashboardCard, { label: string; hint: string }> = {
  teamInvites: { label: "Team Invites", hint: "Invites sent in the last 7 days, on the dashboard." },
  availabilityReminder: { label: "Availability reminder", hint: "A nudge to set your weekly hours, until you have." },
  locationHoursReminder: { label: "Opening hours reminder", hint: "Admins: locations without opening hours, which coverage gaps need." },
  positionsReminder: { label: "Positions reminder", hint: "Admins: people who don't have a position yet." },
};
