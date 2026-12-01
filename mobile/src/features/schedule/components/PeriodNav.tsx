import { Pressable, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { Text } from "@/components/ui/Text";
import { useColors } from "@/theme/useColors";

/** Previous / next arrows around the period's label, and a jump back to the current one. */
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
      accessibilityLabel={`${dir === "left" ? "Previous" : "Next"} ${unit}`}
      hitSlop={6}
      style={{ width: 34, height: 34, borderRadius: 9, borderWidth: 1, borderColor: c.brd2, backgroundColor: c.surf, alignItems: "center", justifyContent: "center", opacity: disabled ? 0.4 : 1 }}
    >
      <Feather name={`chevron-${dir}`} size={16} color={c.tx2} />
    </Pressable>
  );
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      {arrow("left", onPrev, prevDisabled)}
      {arrow("right", onNext)}
      <Text variant="heading" style={{ flex: 1, marginLeft: 4 }} numberOfLines={1}>{label}</Text>
      <Pressable onPress={onToday} style={{ height: 34, paddingHorizontal: 12, borderRadius: 9, borderWidth: 1, borderColor: c.brd2, backgroundColor: c.surf, justifyContent: "center" }}>
        <Text variant="small" color="tx2" weight="500">{todayLabel}</Text>
      </Pressable>
    </View>
  );
}
