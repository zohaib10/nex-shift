import { Pressable } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useTheme } from "@/theme/ThemeContext";
import { useColors } from "@/theme/useColors";

/** Sun in dark mode, moon in light, like the web's top bar. Flips the theme. */
export function ThemeToggle({ style }: { style?: object }) {
  const c = useColors();
  const { scheme, toggle } = useTheme();
  return (
    <Pressable
      onPress={toggle}
      accessibilityRole="button"
      accessibilityLabel={scheme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
      hitSlop={6}
      style={({ pressed }) => [{ width: 32, height: 32, borderRadius: 8, backgroundColor: c.surf2, borderWidth: 1, borderColor: c.brd, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.7 : 1 }, style]}
    >
      <Feather name={scheme === "dark" ? "sun" : "moon"} size={15} color={c.tx2} />
    </Pressable>
  );
}
