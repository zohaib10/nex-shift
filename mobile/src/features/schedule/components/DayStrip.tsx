import { Pressable, View } from "react-native";
import { Text } from "@/components/ui/Text";
import { useColors } from "@/theme/useColors";
import type { DateKey, WeekDay } from "../utils/time";

/** The week as seven tappable days. A dot marks days with shifts. */
export function DayStrip({ days, selected, shiftCount, onSelect }: { days: WeekDay[]; selected: DateKey; shiftCount: (day: DateKey) => number; onSelect: (day: DateKey) => void }) {
  const c = useColors();
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: "row", gap: 5 }}>
      {days.map((d) => {
        const active = d.key === selected;
        const count = shiftCount(d.key);
        return (
          <Pressable
            key={d.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={`${d.dayName} ${d.dayNum}, ${count} shift${count === 1 ? "" : "s"}`}
            onPress={() => onSelect(d.key)}
            style={{ flex: 1, alignItems: "center", gap: 3, paddingVertical: 8, borderRadius: 11, borderWidth: 1, borderColor: active ? c.acc : c.brd, backgroundColor: active ? c.acc : c.surf }}
          >
            <Text variant="eyebrow" style={{ fontSize: 9.5, color: active ? c.onAcc : c.tx3 }}>{d.dayName}</Text>
            <Text weight="600" style={{ fontSize: 16, color: active ? c.onAcc : d.isToday ? c.acc : c.tx }}>{d.dayNum}</Text>
            <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: count === 0 ? "transparent" : active ? c.onAcc : c.tx3 }} />
          </Pressable>
        );
      })}
    </View>
  );
}
