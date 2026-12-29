import { Pressable, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import type { DraftRange } from "@/lib/weekly-hours/draft";
import { Text } from "@/components/ui/Text";
import { TimeField } from "@/components/ui/TimeField";
import { Toggle } from "@/components/ui/Toggle";
import { useColors } from "@/theme/useColors";

/** "09:00" → "9 AM", "13:30" → "1:30 PM". */
function shortTime(v: string): string {
  const [h, m] = v.split(":").map(Number);
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "AM" : "PM"}`;
}

/** "9 AM – 5 PM", "9 AM – 1 PM, +1 more", or "Unavailable". */
function summary(ranges: DraftRange[]): string {
  if (!ranges.length) return "Unavailable";
  const first = `${shortTime(ranges[0].start)} – ${shortTime(ranges[0].end)}`;
  return ranges.length > 1 ? `${first}, +${ranges.length - 1} more` : first;
}

/**
 * One weekday: a compact row (name, its hours, on/off), and when expanded,
 * its time ranges to edit. Turning a day on opens it. A day with a problem
 * shows it even while collapsed.
 */
export function WeekdayHoursRow({
  name,
  ranges,
  error,
  onChange,
  first,
  expanded,
  onToggleExpanded,
}: {
  name: string;
  ranges: DraftRange[];
  error: string | null;
  onChange: (r: DraftRange[]) => void;
  first: boolean;
  expanded: boolean;
  onToggleExpanded: (open?: boolean) => void;
}) {
  const c = useColors();
  const on = ranges.length > 0;
  const set = (i: number, patch: Partial<DraftRange>) => onChange(ranges.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  return (
    <View style={{ borderTopWidth: first ? 0 : 1, borderTopColor: c.divider }}>
      <Pressable
        onPress={() => on && onToggleExpanded()}
        disabled={!on}
        accessibilityRole="button"
        accessibilityLabel={`${name}, ${summary(ranges)}`}
        accessibilityHint={on ? (expanded ? "Hides the hours" : "Edits the hours") : undefined}
        accessibilityState={{ expanded: on ? expanded : undefined }}
        style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, paddingLeft: 14, paddingRight: 10, minHeight: 52, backgroundColor: pressed ? c.surf2 : "transparent" })}
      >
        <Text weight="600" style={{ width: 92 }}>{name}</Text>
        <Text variant="small" color={on ? "tx" : "tx3"} style={{ flex: 1 }} numberOfLines={1}>{summary(ranges)}</Text>
        <Toggle
          value={on}
          onValueChange={(v) => {
            onChange(v ? [{ start: "09:00", end: "17:00" }] : []);
            onToggleExpanded(v);
          }}
          accessibilityLabel={`Available on ${name}`}
        />
        <Feather name={expanded ? "chevron-up" : "chevron-down"} size={16} color={on ? c.tx3 : "transparent"} />
      </Pressable>

      {on && expanded && (
        <View style={{ paddingHorizontal: 14, paddingBottom: 12, gap: 8 }}>
          {ranges.map((r, i) => (
            <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <View style={{ flex: 1 }}><TimeField value={r.start} onChange={(v) => set(i, { start: v })} /></View>
              <Text color="tx3">–</Text>
              <View style={{ flex: 1 }}><TimeField value={r.end} onChange={(v) => set(i, { end: v })} /></View>
              <Pressable onPress={() => onChange(ranges.filter((_, j) => j !== i))} accessibilityRole="button" accessibilityLabel="Remove these hours" hitSlop={10} style={{ width: 32, height: 32, alignItems: "center", justifyContent: "center" }}>
                <Feather name="x" size={17} color={c.tx3} />
              </Pressable>
            </View>
          ))}
          <Pressable onPress={() => onChange([...ranges, { start: "18:00", end: "22:00" }])} accessibilityRole="button" hitSlop={8} style={{ alignSelf: "flex-start", minHeight: 32, justifyContent: "center" }}>
            <Text variant="small" color="acc" weight="600">+ Add hours</Text>
          </Pressable>
        </View>
      )}
      {error && <Text variant="caption" color="red" style={{ paddingHorizontal: 14, paddingBottom: 10 }}>{error}</Text>}
    </View>
  );
}
