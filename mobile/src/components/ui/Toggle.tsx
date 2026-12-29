import { Platform, Switch, View } from "react-native";
import { useColors } from "@/theme/useColors";

/**
 * The app's on/off switch. The native switch sits in a box of its own size,
 * centred, so it lines up with the text in its row (on its own it can render
 * offset there). The off track is filled on iOS too (`ios_backgroundColor`),
 * so an off switch stays visible on a white card.
 */
export function Toggle({
  value,
  onValueChange,
  disabled,
  accessibilityLabel,
}: {
  value: boolean;
  onValueChange: (v: boolean) => void;
  disabled?: boolean;
  accessibilityLabel: string;
}) {
  const c = useColors();
  return (
    <View style={{ width: 51, height: 31, alignItems: "center", justifyContent: "center" }}>
      <Switch
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        trackColor={{ true: c.acc, false: c.brd2 }}
        ios_backgroundColor={c.brd2}
        thumbColor={Platform.OS === "android" ? c.surf : undefined}
        accessibilityLabel={accessibilityLabel}
      />
    </View>
  );
}
