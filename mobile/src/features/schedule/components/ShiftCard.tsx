import type * as React from "react";
import { View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { PositionChip } from "@/features/positions/components/PositionChip";
import { Text } from "@/components/ui/Text";
import { useColors } from "@/theme/useColors";
import type { Shift } from "../hooks/useShifts";
import { shiftState } from "../utils/state";
import { addDays, dateKeyIn, dayLabel, formatHours, hoursBetween, timeRange } from "../utils/time";
import { ShiftStateBadge } from "./ShiftStateBadge";

/** One of the signed-in person's shifts, as a card. Mirrors web's ShiftTile. */
export function ShiftCard({
  shift,
  tz,
  locationName,
  now,
  actions,
}: {
  shift: Shift;
  tz: string;
  locationName?: string;
  now: Date;
  /** Under the details: Accept / Decline, Request a change. */
  actions?: React.ReactNode;
}) {
  const c = useColors();
  const state = shiftState(shift, now);
  const running = state === "in_progress";
  const faded = state === "cancelled" || state === "completed";
  const color = shift.position?.color ?? c.acc;
  return (
    <View
      style={{
        backgroundColor: c.surf,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: running ? c.accBrd : state === "needs_response" ? "rgba(255,176,0,0.45)" : c.brd,
        borderTopWidth: 3,
        borderTopColor: color,
        padding: 14,
        gap: 8,
        opacity: faded ? 0.6 : 1,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <Text variant="eyebrow" color={running ? "acc" : "tx3"}>{whenLabel(shift.startsAt, now, tz)}</Text>
        <ShiftStateBadge state={state} />
      </View>
      <Text variant="title" style={{ fontSize: 22, textDecorationLine: state === "cancelled" ? "line-through" : "none" }}>
        {timeRange(shift.startsAt, shift.endsAt, tz)}
      </Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 12, rowGap: 6 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
          <Feather name="clock" size={12} color={c.tx3} />
          <Text variant="small" color="tx2">{formatHours(hoursBetween(shift.startsAt, shift.endsAt))}</Text>
        </View>
        {locationName && (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
            <Feather name="map-pin" size={12} color={c.tx3} />
            <Text variant="small" color="tx2">{locationName}</Text>
          </View>
        )}
        {shift.position && <PositionChip position={shift.position} />}
      </View>
      {shift.notes && (
        <View style={{ backgroundColor: c.surf2, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 7 }}>
          <Text variant="small" color="tx2">{shift.notes}</Text>
        </View>
      )}
      {actions && <View style={{ borderTopWidth: 1, borderTopColor: c.brd, paddingTop: 10, marginTop: 2 }}>{actions}</View>}
    </View>
  );
}

/** "Today", "Tomorrow", else "Fri, Nov 21", in the location's timezone. */
function whenLabel(startsAt: string, now: Date, tz: string): string {
  const today = dateKeyIn(now, tz);
  const day = dateKeyIn(startsAt, tz);
  if (day === today) return "Today";
  if (day === addDays(today, 1)) return "Tomorrow";
  return dayLabel(day);
}
