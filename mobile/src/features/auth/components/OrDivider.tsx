import { View } from "react-native";
import { Text } from "@/components/ui/Text";
import { useColors } from "@/theme/useColors";

export function OrDivider({ label }: { label: string }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <View style={{ flex: 1, height: 1, backgroundColor: c.brd }} />
      <Text variant="caption" color="tx3">{label}</Text>
      <View style={{ flex: 1, height: 1, backgroundColor: c.brd }} />
    </View>
  );
}
