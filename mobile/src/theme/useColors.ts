import { DARK, LIGHT, type Colors } from "./colors";
import { useTheme } from "./ThemeContext";

/** The palette for the theme in effect (see ThemeContext). */
export function useColors(): Colors {
  return useTheme().scheme === "dark" ? DARK : LIGHT;
}
