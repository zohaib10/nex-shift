import type * as React from "react";
import { Pressable, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useColors } from "@/theme/useColors";
import { Text } from "./Text";

/**
 * A tappable row with a checkbox, for choosing several things (positions,
 * locations). `right` sits at the end, e.g. a role picker for a checked row.
 */
export function CheckRow({
  label,
  detail,
  checked,
  onPress,
  disabled = false,
  right,
  first = false,
}: {
  label: string;
  detail?: string;
  checked: boolean;
  onPress: () => void;
  disabled?: boolean;
  right?: React.ReactNode;
  first?: boolean;
}) {
  const c = useColors();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingVertical: 12, borderTopWidth: first ? 0 : 1, borderTopColor: c.brd, opacity: disabled ? 0.5 : 1 }}>
      <Pressable
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="checkbox"
        accessibilityState={{ checked, disabled }}
        style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 10 }}
      >
        <Feather name={checked ? "check-square" : "square"} size={18} color={checked ? c.acc : c.tx3} />
        <View style={{ flex: 1 }}>
          <Text weight="500">{label}</Text>
          {detail ? <Text variant="caption" color="tx2">{detail}</Text> : null}
        </View>
      </Pressable>
      {right}
    </View>
  );
}
