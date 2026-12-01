import type { TextStyle } from "react-native";
import { PlusJakartaSans_400Regular } from "@expo-google-fonts/plus-jakarta-sans/400Regular";
import { PlusJakartaSans_500Medium } from "@expo-google-fonts/plus-jakarta-sans/500Medium";
import { PlusJakartaSans_600SemiBold } from "@expo-google-fonts/plus-jakarta-sans/600SemiBold";
import { PlusJakartaSans_700Bold } from "@expo-google-fonts/plus-jakarta-sans/700Bold";
import { Geist_700Bold } from "@expo-google-fonts/geist/700Bold";

/**
 * The web's fonts: Plus Jakarta Sans for everything (`font-plus` on <body>),
 * Geist for the wordmark. Custom fonts on Android ignore `fontWeight`, so
 * each weight is its own family; pick one with `fontFor`.
 */
export const FONT_FILES = {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  Geist_700Bold,
};

export const WORDMARK_FONT = "Geist_700Bold";

export function fontFor(weight: TextStyle["fontWeight"] = "400"): string {
  const w = weight === "bold" ? 700 : weight === "normal" ? 400 : Number(weight) || 400;
  if (w >= 700) return "PlusJakartaSans_700Bold";
  if (w >= 600) return "PlusJakartaSans_600SemiBold";
  if (w >= 500) return "PlusJakartaSans_500Medium";
  return "PlusJakartaSans_400Regular";
}
