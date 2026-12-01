import { Pressable, View } from "react-native";
import { useColors } from "@/theme/useColors";
import { Text } from "./Text";

/** Two to four mutually exclusive choices in a row. */
export function Segmented<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  const c = useColors();
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: "row", backgroundColor: c.surf2, borderRadius: 11, padding: 3, gap: 3 }}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(o.value)}
            style={{ flex: 1, height: 34, borderRadius: 9, alignItems: "center", justifyContent: "center", backgroundColor: active ? c.surf : "transparent", borderWidth: active ? 1 : 0, borderColor: c.brd }}
          >
            <Text variant="small" weight={active ? "600" : "500"} color={active ? "tx" : "tx2"}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
