import { Platform, View } from "react-native";
import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { useTheme } from "@/theme/ThemeContext";
import { useColors } from "@/theme/useColors";
import { PickerButton } from "./PickerButton";

/** "13:30" → "1:30 PM" */
export function formatTime12(value: string): string {
  const [h, m] = value.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** Only the clock fields matter, so the device's timezone never comes into it. */
const toDate = (v: string) => {
  const d = new Date(2000, 0, 1);
  d.setHours(Number(v.slice(0, 2)), Number(v.slice(3, 5)), 0, 0);
  return d;
};
const fromDate = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

/** A time of day, "HH:mm" (24h), in 15-minute steps. The native picker on each platform. */
export function TimeField({ value, onChange, disabled }: { value: string; onChange: (v: string) => void; disabled?: boolean }) {
  const { scheme } = useTheme();
  const c = useColors();
  if (Platform.OS === "ios") {
    return (
      <View style={{ alignItems: "flex-start", opacity: disabled ? 0.5 : 1 }} pointerEvents={disabled ? "none" : "auto"}>
        <DateTimePicker themeVariant={scheme} accentColor={c.acc} mode="time" display="compact" minuteInterval={15} value={toDate(value)} onChange={(_, d) => d && onChange(fromDate(d))} />
      </View>
    );
  }
  return (
    <PickerButton
      label={formatTime12(value)}
      icon="clock"
      disabled={disabled}
      onPress={() =>
        DateTimePickerAndroid.open({
          mode: "time",
          value: toDate(value),
          minuteInterval: 15,
          onChange: (e, d) => e.type === "set" && d && onChange(fromDate(d)),
        })
      }
    />
  );
}
