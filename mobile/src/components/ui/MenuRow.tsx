import type * as React from "react";
import { Pressable, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useColors } from "@/theme/useColors";
import { Text } from "./Text";

/**
 * One row of a settings menu: an icon, a label with an optional hint, and a
 * chevron when it opens something. `leading` replaces the icon (e.g. a brand logo). `right` replaces the chevron (e.g. a
 * status or a switch). `danger` tints it red. Group rows in a `MenuCard`.
 */
export function MenuRow({
  icon,
  leading,
  label,
  hint,
  onPress,
  right,
  danger = false,
  disabled = false,
}: {
  icon?: React.ComponentProps<typeof Feather>["name"];
  leading?: React.ReactNode;
  label: string;
  hint?: string | null;
  onPress?: () => void;
  right?: React.ReactNode;
  danger?: boolean;
  disabled?: boolean;
}) {
  const c = useColors();
  const pressable = !!onPress && !disabled;
  return (
    <Pressable
      onPress={onPress}
      disabled={!pressable}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityState={onPress ? { disabled: !pressable } : undefined}
      accessibilityLabel={hint ? `${label}. ${hint}` : label}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 11, minHeight: 56, opacity: disabled ? 0.55 : 1, backgroundColor: pressed ? c.surf2 : "transparent" })}
    >
      {leading ? (
        <View style={{ width: 32, height: 32, borderRadius: 8, backgroundColor: c.surf2, alignItems: "center", justifyContent: "center" }}>{leading}</View>
      ) : icon ? (
        <View style={{ width: 32, height: 32, borderRadius: 8, backgroundColor: danger ? c.redBg : c.accBg, alignItems: "center", justifyContent: "center" }}>
          <Feather name={icon} size={17} color={danger ? c.red : c.acc} />
        </View>
      ) : null}
      <View style={{ flex: 1, gap: 1 }}>
        <Text weight="500" color={danger ? "red" : "tx"}>{label}</Text>
        {hint ? <Text variant="caption" color="tx2">{hint}</Text> : null}
      </View>
      {right ?? (onPress ? <Feather name="chevron-right" size={18} color={c.tx3} /> : null)}
    </Pressable>
  );
}
