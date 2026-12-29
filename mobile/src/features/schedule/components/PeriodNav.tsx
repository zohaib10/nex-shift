import { Pressable, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { Text } from "@/components/ui/Text";
import { useColors } from "@/theme/useColors";

/** ‹ Dec 14 – 20 ›, then a jump back to the current period on the right. Disabled arrows are dimmed and say so to screen readers. */
export function PeriodNav({
  label,
  onPrev,
  onNext,
  onToday,
  unit = "week",
  todayLabel = "Today",
  prevDisabled = false,
}: {
  label: string;
  onPrev: () => void;
  onNext: () => void;
  onToday: () => void;
  unit?: "week" | "month";
  todayLabel?: string;
  prevDisabled?: boolean;
}) {
  const c = useColors();
  const arrow = (dir: "left" | "right", onPress: () => void, disabled = false) => (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={`${dir === "left" ? "Previous" : "Next"} ${unit}`}
      accessibilityState={{ disabled }}
      hitSlop={6}
      style={({ pressed }) => ({ width: 36, height: 36, borderRadius: 10, backgroundColor: pressed ? c.brd : c.surf2, alignItems: "center", justifyContent: "center", opacity: disabled ? 0.35 : 1 })}
    >
      <Feather name={`chevron-${dir}`} size={18} color={disabled ? c.tx4 : c.tx} />
    </Pressable>
  );
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      {arrow("left", onPrev, prevDisabled)}
      <Text variant="heading" style={{ textAlign: "center", minWidth: 120, flexShrink: 1 }} numberOfLines={1}>{label}</Text>
      {arrow("right", onNext)}
      <View style={{ flex: 1 }} />
      <Pressable onPress={onToday} accessibilityRole="button" hitSlop={6} style={({ pressed }) => ({ height: 36, paddingHorizontal: 10, borderRadius: 10, justifyContent: "center", opacity: pressed ? 0.6 : 1 })}>
        <Text variant="small" color="acc" weight="600">{todayLabel}</Text>
      </Pressable>
    </View>
  );
}
