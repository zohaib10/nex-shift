import { View } from "react-native";
import { Text } from "@/components/ui/Text";
import { tint } from "../utils/colors";

/** A position's name in its colour. */
export function PositionChip({ position }: { position: { name: string; color: string } }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: tint(position.color, 0.14), borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2, alignSelf: "flex-start" }}>
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: position.color }} />
      <Text variant="caption" weight="600" style={{ color: position.color }}>{position.name}</Text>
    </View>
  );
}
