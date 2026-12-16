import { View } from "react-native";
import { Text } from "@/components/ui/Text";
import { useColors } from "@/theme/useColors";

const STEPS = ["Organization", "Location", "Team", "Review"];

/** Where they are in onboarding's four steps. Mirrors the web wizard's step list. */
export function StepProgress({ step }: { step: number }) {
  const c = useColors();
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", gap: 6 }}>
        {STEPS.map((label, i) => (
          <View key={label} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i + 1 <= step ? c.acc : c.brd2 }} />
        ))}
      </View>
      <Text variant="eyebrow" color="tx3">
        Step {step} of {STEPS.length} · {STEPS[step - 1]}
      </Text>
    </View>
  );
}
