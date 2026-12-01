import { ActivityIndicator, Pressable, View, type StyleProp, type ViewStyle } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useColors } from "@/theme/useColors";
import { Text } from "./Text";

type Variant = "primary" | "secondary" | "danger" | "ghost";

/** The app's button. `icon` is a Feather icon name. */
export function Button({
  label,
  onPress,
  variant = "primary",
  size = "md",
  icon,
  loading = false,
  disabled = false,
  style,
}: {
  label: string;
  onPress: () => void;
  variant?: Variant;
  size?: "md" | "sm";
  icon?: React.ComponentProps<typeof Feather>["name"];
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useColors();
  const fg = variant === "primary" ? c.onAcc : variant === "danger" ? c.red : variant === "ghost" ? c.acc : c.tx;
  const bg = variant === "primary" ? c.acc : "transparent";
  const border = variant === "primary" || variant === "ghost" ? "transparent" : variant === "danger" ? c.red : c.brd2;
  const height = size === "md" ? 46 : 34;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        { height, paddingHorizontal: size === "md" ? 18 : 12, borderRadius: size === "md" ? 12 : 9, backgroundColor: bg, borderWidth: 1, borderColor: border, alignItems: "center", justifyContent: "center", opacity: disabled ? 0.5 : pressed ? 0.75 : 1 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          {icon && <Feather name={icon} size={size === "md" ? 16 : 13} color={fg} />}
          <Text variant={size === "md" ? "body" : "small"} weight="600" style={{ color: fg }}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}
