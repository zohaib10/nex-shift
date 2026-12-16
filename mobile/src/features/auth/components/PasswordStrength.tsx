import { View } from "react-native";
import { Text } from "@/components/ui/Text";
import { useColors } from "@/theme/useColors";
import { STRENGTH_LABELS, strengthScore } from "../utils/passwordStrength";

/** Four bars and a word under a new password. Mirrors web's PasswordStrength. */
export function PasswordStrength({ password }: { password: string }) {
  const c = useColors();
  if (!password) return null;
  const score = strengthScore(password);
  const color = score <= 1 ? c.red : score === 2 ? c.amber : c.acc;
  return (
    <View style={{ marginTop: 8, gap: 5 }}>
      <View style={{ flexDirection: "row", gap: 3 }}>
        {[1, 2, 3, 4].map((i) => (
          <View key={i} style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: i <= score ? color : c.brd2 }} />
        ))}
      </View>
      {score > 0 && <Text variant="caption" style={{ color }}>{STRENGTH_LABELS[score - 1]}</Text>}
    </View>
  );
}
