import * as React from "react";
import { Pressable, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { MenuRow } from "@/components/ui/MenuRow";
import { Sheet } from "@/components/ui/Sheet";
import { Card } from "@/components/ui/Card";
import { Text } from "@/components/ui/Text";
import { track } from "@/lib/analytics";
import { useColors } from "@/theme/useColors";
import { useTheme, type ThemeMode } from "@/theme/ThemeContext";

const MODES: { value: ThemeMode; label: string; hint: string; icon: React.ComponentProps<typeof Feather>["name"] }[] = [
  { value: "light", label: "Light", hint: "Always light", icon: "sun" },
  { value: "dark", label: "Dark", hint: "Always dark", icon: "moon" },
  { value: "system", label: "System", hint: "Follows your phone's setting", icon: "smartphone" },
];

/** Me → Personal settings → Appearance: the current mode; opens Light / Dark / System. Saved on the device, as before. */
export function AppearanceRow() {
  const c = useColors();
  const { mode, setMode } = useTheme();
  const [open, setOpen] = React.useState(false);
  const current = MODES.find((m) => m.value === mode) ?? MODES[2];
  return (
    <>
      <MenuRow
        icon="sun"
        label="Appearance"
        onPress={() => setOpen(true)}
        right={
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <Text variant="small" color="tx2">{current.label}</Text>
            <Feather name="chevron-right" size={18} color={c.tx3} />
          </View>
        }
      />
      <Sheet visible={open} onClose={() => setOpen(false)} title="Appearance">
        <Card padded={false}>
          {MODES.map((m, i) => (
            <Pressable
              key={m.value}
              onPress={() => {
                setMode(m.value);
                track("THEME_CHANGED", { metadata: { theme: m.value } });
                setOpen(false);
              }}
              accessibilityRole="radio"
              accessibilityState={{ checked: m.value === mode }}
              style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, minHeight: 56, borderTopWidth: i ? 1 : 0, borderTopColor: c.divider, backgroundColor: pressed ? c.surf2 : "transparent" })}
            >
              <Feather name={m.icon} size={18} color={c.tx2} />
              <View style={{ flex: 1 }}>
                <Text weight="500">{m.label}</Text>
                <Text variant="caption" color="tx2">{m.hint}</Text>
              </View>
              {m.value === mode && <Feather name="check" size={18} color={c.acc} />}
            </Pressable>
          ))}
        </Card>
      </Sheet>
    </>
  );
}
