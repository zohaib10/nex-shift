import type { ShiftRequestStatus, ShiftRequestType } from "../hooks/useShiftRequests";

export const REQUEST_TYPE_LABEL: Record<ShiftRequestType, string> = {
  time_off: "Time off",
  time_change: "Time change",
  swap: "Swap",
};

export const REQUEST_STATUS_INFO: Record<ShiftRequestStatus, { label: string; className: string }> = {
  awaiting_coworker: { label: "Waiting on coworker", className: "bg-[rgba(255,176,0,0.12)] text-[#FFB000]" },
  pending: { label: "Waiting on manager", className: "bg-[rgba(255,176,0,0.12)] text-[#FFB000]" },
  approved: { label: "Approved", className: "bg-acc-bg text-acc" },
  denied: { label: "Denied", className: "bg-[rgba(255,77,77,0.1)] text-[#FF4D4D]" },
  declined: { label: "Declined", className: "bg-[rgba(255,77,77,0.1)] text-[#FF4D4D]" },
  cancelled: { label: "Withdrawn", className: "bg-surf2 text-tx3" },
};

export const personName = (p: { firstName: string; lastName: string }) => `${p.firstName} ${p.lastName}`.trim() || "Unnamed";
