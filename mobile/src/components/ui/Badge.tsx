import { View } from "react-native";
import { useColors } from "@/theme/useColors";
import type { Colors } from "@/theme/colors";
import { Text } from "./Text";

export type Tone = "neutral" | "muted" | "acc" | "blue" | "amber" | "red";

export function toneColors(tone: Tone, c: Colors): { fg: string; bg: string } {
  switch (tone) {
    case "acc": return { fg: c.acc, bg: c.accBg };
    case "blue": return { fg: c.blu, bg: c.bluBg };
    case "amber": return { fg: c.amber, bg: c.amberBg };
    case "red": return { fg: c.red, bg: c.redBg };
    case "muted": return { fg: c.tx3, bg: c.surf2 };
    default: return { fg: c.tx2, bg: c.surf2 };
  }
}

/**
 * A small status label in sentence case. `dot` adds a coloured dot, so the
 * status reads by more than the colour of the text.
 */
export function Badge({ label, tone = "neutral", dot = false }: { label: string; tone?: Tone; dot?: boolean }) {
  const c = useColors();
  const { fg, bg } = toneColors(tone, c);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: bg, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2, alignSelf: "flex-start" }}>
      {dot && <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: fg }} />}
      <Text variant="caption" weight="600" style={{ color: fg, fontSize: 11.5 }}>{label}</Text>
    </View>
  );
}
