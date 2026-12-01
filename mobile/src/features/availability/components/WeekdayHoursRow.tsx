import { Pressable, Switch, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import type { DraftRange } from "@/lib/weekly-hours/draft";
import { Text } from "@/components/ui/Text";
import { TimeField } from "@/components/ui/TimeField";
import { useColors } from "@/theme/useColors";

/** One weekday: on/off, and its time ranges when on. */
export function WeekdayHoursRow({ name, ranges, error, onChange, first }: { name: string; ranges: DraftRange[]; error: string | null; onChange: (r: DraftRange[]) => void; first: boolean }) {
  const c = useColors();
  const on = ranges.length > 0;
  const set = (i: number, patch: Partial<DraftRange>) => onChange(ranges.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  return (
    <View style={{ paddingHorizontal: 14, paddingVertical: 11, gap: 8, borderTopWidth: first ? 0 : 1, borderTopColor: c.brd }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Text weight="600">{name}</Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Text variant="caption" color="tx3">{on ? "Available" : "Unavailable"}</Text>
          <Switch
            value={on}
            onValueChange={(v) => onChange(v ? [{ start: "09:00", end: "17:00" }] : [])}
            trackColor={{ true: c.acc, false: c.brd2 }}
            accessibilityLabel={`Available on ${name}`}
          />
        </View>
      </View>
      {ranges.map((r, i) => (
        <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <View style={{ flex: 1 }}><TimeField value={r.start} onChange={(v) => set(i, { start: v })} /></View>
          <Text color="tx3">–</Text>
          <View style={{ flex: 1 }}><TimeField value={r.end} onChange={(v) => set(i, { end: v })} /></View>
          <Pressable onPress={() => onChange(ranges.filter((_, j) => j !== i))} accessibilityLabel="Remove these hours" hitSlop={8}>
            <Feather name="x" size={17} color={c.tx3} />
          </Pressable>
        </View>
      ))}
      {on && (
        <Pressable onPress={() => onChange([...ranges, { start: "18:00", end: "22:00" }])} hitSlop={6} style={{ alignSelf: "flex-start" }}>
          <Text variant="small" color="acc" weight="500">+ Add hours</Text>
        </Pressable>
      )}
      {error && <Text variant="caption" color="red">{error}</Text>}
    </View>
  );
}
