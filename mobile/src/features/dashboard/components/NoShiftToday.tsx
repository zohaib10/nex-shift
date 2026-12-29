import { View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { Card } from "@/components/ui/Card";
import { Text } from "@/components/ui/Text";
import { useColors } from "@/theme/useColors";

/** Home's today slot when there's no shift: one compact, friendly line. */
export function NoShiftToday() {
  const c = useColors();
  return (
    <Card style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: c.accBg, alignItems: "center", justifyContent: "center" }}>
        <Feather name="sun" size={18} color={c.acc} />
      </View>
      <View style={{ flex: 1 }}>
        <Text weight="600">No shift today</Text>
        <Text variant="small" color="tx2">Enjoy your day off.</Text>
      </View>
    </Card>
  );
}
