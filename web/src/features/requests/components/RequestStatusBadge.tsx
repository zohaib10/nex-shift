import type { ShiftRequestStatus } from "../hooks/useShiftRequests";
import { REQUEST_STATUS_INFO } from "../utils/labels";

export function RequestStatusBadge({ status }: { status: ShiftRequestStatus }) {
  const info = REQUEST_STATUS_INFO[status];
  return (
    <span className={`inline-flex items-center text-[0.62rem] font-[600] uppercase tracking-[0.05em] px-[7px] py-[2px] rounded-full whitespace-nowrap ${info.className}`}>
      {info.label}
    </span>
  );
}
