// Copied from web/src/features/schedule/utils/state.ts — keep the two in step. Here badges use tones, not class names.
import type { Shift } from "../hooks/useShifts";
import type { Tone } from "@/components/ui/Badge";

/**
 * What a shift is right now. Cancelled, no-show and draft are stored; the
 * rest follow from the times, so they never go stale.
 */
export type ShiftState = "draft" | "cancelled" | "no_show" | "needs_response" | "upcoming" | "in_progress" | "completed";

export function shiftState(shift: Shift, now: Date): ShiftState {
  if (shift.status === "draft") return "draft";
  if (shift.status === "cancelled") return "cancelled";
  if (shift.noShowAt) return "no_show";
  const t = now.getTime();
  // Outside their availability and not answered yet; once it starts it's simply theirs.
  if (t < new Date(shift.startsAt).getTime()) return shift.responseStatus === "pending" ? "needs_response" : "upcoming";
  if (t < new Date(shift.endsAt).getTime()) return "in_progress";
  return "completed";
}

/** How each state's badge reads. The phone app maps tones to its palette (components/ui/Badge). */
export const SHIFT_STATE_INFO: Record<ShiftState, { label: string; tone: Tone }> = {
  draft: { label: "Draft", tone: "muted" },
  needs_response: { label: "Needs response", tone: "amber" },
  upcoming: { label: "Upcoming", tone: "blue" },
  in_progress: { label: "In progress", tone: "acc" },
  completed: { label: "Completed", tone: "neutral" },
  no_show: { label: "No-show", tone: "red" },
  cancelled: { label: "Cancelled", tone: "muted" },
};

/** Shifts that count as scheduled work: not draft, not cancelled. */
export const isLive = (s: Shift) => s.status === "published";
