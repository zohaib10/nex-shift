import { View } from "react-native";
import { PositionChip } from "@/features/positions/components/PositionChip";
import { Text } from "@/components/ui/Text";
import { useColors } from "@/theme/useColors";
import type { Shift } from "../hooks/useShifts";
import { shiftState } from "../utils/state";
import { formatHours, hoursBetween, timeRange } from "../utils/time";
import { ShiftStateBadge } from "./ShiftStateBadge";

/** A shift as a line in a list: time, who, position, state. Mirrors web's ShiftListItem. */
export function ShiftListRow({ shift, tz, subtitle, now, first }: { shift: Shift; tz: string; subtitle?: string; now: Date; first: boolean }) {
  const c = useColors();
  const state = shiftState(shift, now);
  return (
    <View style={{ flexDirection: "row", gap: 10, paddingHorizontal: 14, paddingVertical: 11, borderTopWidth: first ? 0 : 1, borderTopColor: c.brd, opacity: state === "cancelled" ? 0.6 : 1 }}>
      <View style={{ width: 3, borderRadius: 2, backgroundColor: shift.position?.color ?? c.brd2 }} />
      <View style={{ flex: 1, gap: 4 }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 7 }}>
          <Text weight="600" style={{ textDecorationLine: state === "cancelled" ? "line-through" : "none" }}>{timeRange(shift.startsAt, shift.endsAt, tz)}</Text>
          <Text variant="caption" color="tx3">{formatHours(hoursBetween(shift.startsAt, shift.endsAt))}</Text>
          <ShiftStateBadge state={state} />
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 7 }}>
          <Text variant="small" color="tx2">{shift.user ? `${shift.user.firstName} ${shift.user.lastName}`.trim() : "Open shift"}</Text>
          {shift.position && <PositionChip position={shift.position} />}
        </View>
        {subtitle && <Text variant="caption" color="tx3">{subtitle}</Text>}
      </View>
    </View>
  );
}
