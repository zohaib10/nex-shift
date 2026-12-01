import { Pressable, View } from "react-native";
import { router } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { useNeedsAvailability } from "@/features/availability/hooks/useAvailability";
import { Text } from "@/components/ui/Text";
import { useColors } from "@/theme/useColors";

/** Until they've saved availability once. Goes away when they do. */
export function AvailabilityNudge() {
  const c = useColors();
  const needed = useNeedsAvailability();
  if (!needed) return null;
  return (
    <Pressable
      onPress={() => router.push("/availability")}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: c.accBrd, backgroundColor: c.accBg, opacity: pressed ? 0.8 : 1 })}
    >
      <Feather name="clock" size={18} color={c.acc} />
      <View style={{ flex: 1 }}>
        <Text weight="600">Set your availability</Text>
        <Text variant="caption" color="tx2">So you&apos;re only scheduled when you can work.</Text>
      </View>
      <Feather name="chevron-right" size={18} color={c.acc} />
    </Pressable>
  );
}
