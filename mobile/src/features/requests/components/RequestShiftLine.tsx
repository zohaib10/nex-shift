import { View } from "react-native";
import { PositionChip } from "@/features/positions/components/PositionChip";
import { Text } from "@/components/ui/Text";
import { dateKeyIn, dayLabel, timeRange } from "@/features/schedule/utils/time";

/** A shift inside a request: day, time, position, and optionally a label ("You give") or whose it is. */
export function RequestShiftLine({
  shift,
  tz,
  label,
  struck = false,
}: {
  shift: { startsAt: string; endsAt: string; position: { name: string; color: string } | null };
  tz: string;
  label?: string;
  struck?: boolean;
}) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 8, rowGap: 4 }}>
      {label && <Text variant="eyebrow" color="tx3" style={{ width: 66 }}>{label}</Text>}
      <Text variant="small" weight="600" color={struck ? "tx3" : "tx"} style={struck ? { textDecorationLine: "line-through" } : undefined}>
        {dayLabel(dateKeyIn(shift.startsAt, tz))} · {timeRange(shift.startsAt, shift.endsAt, tz)}
      </Text>
      {shift.position && <PositionChip position={shift.position} />}
    </View>
  );
}
