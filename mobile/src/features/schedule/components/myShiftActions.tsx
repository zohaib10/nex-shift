import { RequestShiftAction } from "@/features/requests/components/RequestShiftAction";
import type { Shift } from "../hooks/useShifts";
import { shiftState } from "../utils/state";
import { ShiftResponseActions } from "./ShiftResponseActions";

/**
 * What you can do with one of your own shifts right now: answer it if it's
 * outside your availability, else ask for a change while it's upcoming.
 */
export function myShiftActions(orgId: string, shift: Shift, tz: string, now: Date) {
  const state = shiftState(shift, now);
  if (state === "needs_response") return <ShiftResponseActions orgId={orgId} shiftId={shift.id} />;
  if (state === "upcoming") return <RequestShiftAction orgId={orgId} shift={shift} tz={tz} />;
  return undefined;
}
