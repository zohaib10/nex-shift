import * as React from "react";
import { Pressable, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useColors } from "@/theme/useColors";
import { PickerButton } from "./PickerButton";
import { Sheet } from "./Sheet";
import { Text } from "./Text";

export interface Option<T extends string> {
  value: T;
  label: string;
  /** Under the label, e.g. "Unavailable". */
  detail?: string;
  /** Tints the detail as a warning. */
  warn?: boolean;
}

/** A select: a field showing the choice, opening a sheet with every option. */
export function OptionPicker<T extends string>({
  title,
  value,
  options,
  onChange,
  placeholder = "Choose…",
}: {
  title: string;
  value: T;
  options: Option<T>[];
  onChange: (v: T) => void;
  placeholder?: string;
}) {
  const c = useColors();
  const [open, setOpen] = React.useState(false);
  const current = options.find((o) => o.value === value);
  return (
    <>
      <PickerButton label={current?.label ?? null} placeholder={placeholder} onPress={() => setOpen(true)} accessibilityLabel={title} />
      <Sheet visible={open} onClose={() => setOpen(false)} title={title}>
        <View style={{ backgroundColor: c.surf, borderRadius: 14, borderWidth: 1, borderColor: c.brd, overflow: "hidden" }}>
          {options.map((o, i) => (
            <Pressable
              key={o.value}
              onPress={() => { onChange(o.value); setOpen(false); }}
              accessibilityRole="radio"
              accessibilityState={{ checked: o.value === value }}
              style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", paddingHorizontal: 15, paddingVertical: 13, borderTopWidth: i ? 1 : 0, borderTopColor: c.brd, backgroundColor: pressed ? c.surf2 : "transparent" })}
            >
              <View style={{ flex: 1 }}>
                <Text>{o.label}</Text>
                {o.detail && <Text variant="caption" color={o.warn ? "amber" : "tx3"}>{o.detail}</Text>}
              </View>
              {o.value === value && <Feather name="check" size={17} color={c.acc} />}
            </Pressable>
          ))}
        </View>
      </Sheet>
    </>
  );
}
