import { Pressable, View } from "react-native";
import { tint } from "@/features/positions/utils/colors";
import { Text } from "@/components/ui/Text";
import { useColors } from "@/theme/useColors";
import { openRequestOf, type Shift } from "../hooks/useShifts";
import { timeRange } from "../utils/time";

/** A shift in the manager's schedule. Drafts have a dashed border until published. Mirrors web's ShiftChip. */
export function ShiftChip({ shift, tz, onPress }: { shift: Shift; tz: string; onPress: () => void }) {
  const c = useColors();
  const color = shift.position?.color ?? "#64748B";
  const draft = shift.status === "draft";
  const cancelled = shift.status === "cancelled";
  const noShow = !!shift.noShowAt;
  const response = cancelled || noShow ? null : shift.responseStatus === "pending" ? "Awaiting reply" : shift.responseStatus === "declined" && shift.declinedBy ? `Declined · ${shift.declinedBy.firstName}` : null;
  // A request waiting on a manager; swaps still waiting on the coworker don't show.
  const requested = openRequestOf(shift)?.status === "pending";
  const flag = (text: string, fg: string) => <Text variant="eyebrow" style={{ fontSize: 10, color: fg }}>{text}</Text>;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${draft ? "Draft shift" : "Shift"} ${timeRange(shift.startsAt, shift.endsAt, tz)}${shift.position ? `, ${shift.position.name}` : ""}`}
      style={({ pressed }) => ({
        borderRadius: 9,
        borderWidth: 1,
        borderStyle: draft ? "dashed" : "solid",
        borderColor: tint(color, draft ? 0.6 : 0.35),
        borderLeftWidth: 3,
        borderLeftColor: color,
        backgroundColor: tint(color, draft ? 0.06 : 0.14),
        paddingHorizontal: 10,
        paddingVertical: 7,
        gap: 2,
        opacity: cancelled ? 0.5 : pressed ? 0.75 : 1,
      })}
    >
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <Text weight="600" style={{ textDecorationLine: cancelled ? "line-through" : "none" }}>{timeRange(shift.startsAt, shift.endsAt, tz)}</Text>
        {draft && flag("Draft", c.tx2)}
      </View>
      {shift.position && <Text variant="caption" weight="600" style={{ color }}>{shift.position.name}</Text>}
      {response && flag(response, c.amber)}
      {requested && flag("Change requested", c.amber)}
      {(cancelled || noShow) && flag(cancelled ? "Cancelled" : "No-show", noShow ? c.red : c.tx2)}
    </Pressable>
  );
}
