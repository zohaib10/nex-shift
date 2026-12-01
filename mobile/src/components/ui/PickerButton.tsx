import { Pressable, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useColors } from "@/theme/useColors";
import { Text } from "./Text";

/** A field-shaped button showing the current value; opens a picker. */
export function PickerButton({
  label,
  placeholder,
  onPress,
  icon = "chevron-down",
  disabled,
  accessibilityLabel,
}: {
  label: string | null;
  placeholder?: string;
  onPress: () => void;
  icon?: React.ComponentProps<typeof Feather>["name"];
  disabled?: boolean;
  accessibilityLabel?: string;
}) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => ({ minHeight: 46, flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: c.surf, borderColor: c.brd2, borderWidth: 1, borderRadius: 11, paddingHorizontal: 13, opacity: disabled ? 0.5 : pressed ? 0.8 : 1 })}
    >
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} color={label ? "tx" : "tx3"}>{label ?? placeholder}</Text>
      </View>
      <Feather name={icon} size={15} color={c.tx3} />
    </Pressable>
  );
}
