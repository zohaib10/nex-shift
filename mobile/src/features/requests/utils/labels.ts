// Mirrors web/src/features/requests/utils/labels.ts, with tones in place of class names.
import type { Tone } from "@/components/ui/Badge";
import type { ShiftRequestStatus, ShiftRequestType } from "../hooks/useShiftRequests";

export const REQUEST_TYPE_LABEL: Record<ShiftRequestType, string> = {
  time_off: "Time off",
  time_change: "Time change",
  swap: "Swap",
};

export const REQUEST_STATUS_INFO: Record<ShiftRequestStatus, { label: string; tone: Tone }> = {
  awaiting_coworker: { label: "Waiting on coworker", tone: "amber" },
  pending: { label: "Waiting on manager", tone: "amber" },
  approved: { label: "Approved", tone: "acc" },
  denied: { label: "Denied", tone: "red" },
  declined: { label: "Declined", tone: "red" },
  cancelled: { label: "Withdrawn", tone: "muted" },
};

export const personName = (p: { firstName: string; lastName: string }) => `${p.firstName} ${p.lastName}`.trim() || "Unnamed";
