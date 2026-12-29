import { Text as RNText, StyleSheet, type TextProps, type TextStyle } from "react-native";
import { useColors } from "@/theme/useColors";
import type { Colors } from "@/theme/colors";
import { fontFor } from "@/theme/fonts";

const VARIANTS = {
  /** Page heading, the greeting. */
  display: { fontSize: 24, fontWeight: "700", letterSpacing: -0.5 },
  /** Section heading. */
  title: { fontSize: 18, fontWeight: "600", letterSpacing: -0.3 },
  /** Card heading. */
  heading: { fontSize: 16, fontWeight: "600", letterSpacing: -0.2 },
  body: { fontSize: 15 },
  small: { fontSize: 13 },
  caption: { fontSize: 12 },
  /** A short label over a group (a date, a count). Sentence case, not capitals. */
  eyebrow: { fontSize: 12, fontWeight: "600", letterSpacing: 0 },
} satisfies Record<string, TextStyle>;

export type TextVariant = keyof typeof VARIANTS;

/**
 * Text in the app's type scale, palette and font (Plus Jakarta Sans, as on
 * the web). `color` is a palette key. Weight picks the font file, since
 * custom fonts ignore `fontWeight` on Android.
 */
export function Text({
  variant = "body",
  color = "tx",
  weight,
  style,
  ...rest
}: TextProps & { variant?: TextVariant; color?: keyof Colors; weight?: TextStyle["fontWeight"] }) {
  const c = useColors();
  const flat: TextStyle = StyleSheet.flatten([VARIANTS[variant], { color: c[color] }, style]) ?? {};
  const fontFamily = flat.fontFamily ?? fontFor(weight ?? flat.fontWeight);
  return <RNText {...rest} style={[flat, { fontFamily, fontWeight: undefined }]} />;
}
