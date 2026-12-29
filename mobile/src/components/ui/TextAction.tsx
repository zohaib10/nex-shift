import { Pressable, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useColors } from "@/theme/useColors";
import { Text } from "./Text";

/** A compact text action with a chevron ("Request a change ›", "View all ›"), with a 44-point touch target. */
export function TextAction({ label, onPress }: { label: string; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={{ top: 6, bottom: 6, left: 8, right: 8 }} style={({ pressed }) => ({ minHeight: 44, justifyContent: "center", opacity: pressed ? 0.6 : 1 })}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
        <Text variant="small" color="acc" weight="600">{label}</Text>
        <Feather name="chevron-right" size={15} color={c.acc} />
      </View>
    </Pressable>
  );
}
