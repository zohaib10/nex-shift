import { Image, Text as RNText, View } from "react-native";
import { useColors } from "@/theme/useColors";
import { WORDMARK_FONT } from "@/theme/fonts";

const SIZES = { sm: { icon: 28, text: 15 }, md: { icon: 34, text: 18 }, lg: { icon: 42, text: 22 } };

/**
 * The logo mark and "NexShift" wordmark: "Nex" in the text colour, "Shift"
 * in the accent, Geist bold. Mirrors web/src/components/NexShiftLogo.tsx.
 */
export function NexShiftLogo({ size = "md", showWordmark = true }: { size?: keyof typeof SIZES; showWordmark?: boolean }) {
  const c = useColors();
  const s = SIZES[size];
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }} accessible accessibilityLabel="NexShift">
      <Image source={require("../../assets/images/logo.png")} style={{ width: s.icon, height: s.icon, borderRadius: 8 }} />
      {showWordmark && (
        <RNText style={{ fontFamily: WORDMARK_FONT, fontSize: s.text, letterSpacing: -0.03 * s.text, lineHeight: s.text * 1.15 }}>
          <RNText style={{ color: c.tx }}>Nex</RNText>
          <RNText style={{ color: c.acc }}>Shift</RNText>
        </RNText>
      )}
    </View>
  );
}
