import { Badge } from "@/components/ui/Badge";
import { SHIFT_STATE_INFO, type ShiftState } from "../utils/state";

export function ShiftStateBadge({ state }: { state: ShiftState }) {
  const info = SHIFT_STATE_INFO[state];
  return <Badge label={info.label} tone={info.tone} dot={state === "in_progress"} />;
}
