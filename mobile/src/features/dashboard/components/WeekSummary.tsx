import { View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { Card } from "@/components/ui/Card";
import { Text } from "@/components/ui/Text";
import { useColors } from "@/theme/useColors";
import { formatHours } from "@/features/schedule/utils/time";

/** This week at a glance: shifts, hours scheduled, your open requests. */
export function WeekSummary({ shifts, hours, pendingRequests }: { shifts: number; hours: number; pendingRequests: number }) {
  const c = useColors();
  const items: { icon: React.ComponentProps<typeof Feather>["name"]; value: string; label: string }[] = [
    { icon: "calendar", value: String(shifts), label: shifts === 1 ? "Shift" : "Shifts" },
    { icon: "clock", value: formatHours(hours), label: "Scheduled" },
    { icon: "repeat", value: String(pendingRequests), label: "Pending requests" },
  ];
  return (
    <Card padded={false} style={{ flexDirection: "row" }}>
      {items.map((it, i) => (
        <View key={it.label} accessible accessibilityLabel={`${it.value} ${it.label}`} style={{ flex: 1, padding: 12, gap: 4, borderLeftWidth: i ? 1 : 0, borderLeftColor: c.divider }}>
          <Feather name={it.icon} size={15} color={c.acc} />
          <Text variant="title" style={{ fontSize: 20 }}>{it.value}</Text>
          <Text variant="caption" color="tx2" numberOfLines={1}>{it.label}</Text>
        </View>
      ))}
    </Card>
  );
}
