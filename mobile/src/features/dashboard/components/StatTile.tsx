import { Pressable, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { Text } from "@/components/ui/Text";
import { useColors } from "@/theme/useColors";
import { toneColors, type Tone } from "@/components/ui/Badge";

/** One dashboard number. Half the width, so two sit side by side. */
export function StatTile({ icon, tone, label, value, detail, onPress }: { icon: React.ComponentProps<typeof Feather>["name"]; tone: Tone; label: string; value: string; detail: string; onPress?: () => void }) {
  const c = useColors();
  const { fg, bg } = toneColors(tone, c);
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => ({ flexBasis: "47%", flexGrow: 1, backgroundColor: c.surf, borderWidth: 1, borderColor: c.brd, borderRadius: 14, padding: 14, gap: 3, opacity: pressed ? 0.8 : 1 })}
    >
      <View style={{ width: 28, height: 28, borderRadius: 7, backgroundColor: bg, alignItems: "center", justifyContent: "center", marginBottom: 6 }}>
        <Feather name={icon} size={14} color={fg} />
      </View>
      <Text variant="eyebrow" color="tx2" style={{ fontSize: 10 }}>{label}</Text>
      <Text variant="display" style={{ fontSize: 26 }}>{value}</Text>
      <Text variant="caption" color="tx3" numberOfLines={2}>{detail}</Text>
    </Pressable>
  );
}
