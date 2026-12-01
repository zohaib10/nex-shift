import type * as React from "react";
import { Pressable, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import type { DayAvailability } from "@/features/availability/utils/check";
import { PositionChip } from "@/features/positions/components/PositionChip";
import { formatWindows } from "@/lib/weekly-hours/minutes";
import { Text } from "@/components/ui/Text";
import { useColors } from "@/theme/useColors";
import type { ScheduleRow } from "../utils/rows";

/** One person (or Open shifts) on the day: who, when they're free, their shifts, and + to add one. */
export function DayPersonRow({ row, availability, onAdd, first, children }: { row: ScheduleRow; availability: DayAvailability; onAdd: () => void; first: boolean; children?: React.ReactNode }) {
  const c = useColors();
  const free =
    availability.kind === "off"
      ? availability.date ? `Off${availability.date.note ? ` · ${availability.date.note}` : ""}` : "Unavailable"
      : availability.kind === "hours" ? `Available ${formatWindows(availability.windows)}` : null;
  return (
    <View style={{ paddingHorizontal: 14, paddingVertical: 11, gap: 9, borderTopWidth: first ? 0 : 1, borderTopColor: c.brd }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <View style={{ flex: 1, gap: 4 }}>
          <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
            <Text weight="600" numberOfLines={1} style={{ flexShrink: 1 }}>{row.label}</Text>
            {row.hours && <Text variant="caption" color="tx3">{row.hours} this week</Text>}
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 5 }}>
            {row.positions.map((p) => <PositionChip key={p.id} position={p} />)}
            {row.note && <Text variant="caption" color="tx3" style={{ textTransform: "capitalize" }}>{row.note}</Text>}
            {free && <Text variant="caption" color={availability.kind === "off" ? "amber" : "tx3"}>{free}</Text>}
          </View>
        </View>
        <Pressable
          onPress={onAdd}
          accessibilityLabel={`Add shift for ${row.label}`}
          hitSlop={6}
          style={({ pressed }) => ({ width: 36, height: 36, borderRadius: 9, borderWidth: 1, borderStyle: "dashed", borderColor: c.brd2, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.6 : 1 })}
        >
          <Feather name="plus" size={16} color={c.tx2} />
        </Pressable>
      </View>
      {children}
    </View>
  );
}
