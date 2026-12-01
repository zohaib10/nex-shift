import { Platform, View } from "react-native";
import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { useTheme } from "@/theme/ThemeContext";
import { useColors } from "@/theme/useColors";
import { PickerButton } from "./PickerButton";

/** A calendar day, "YYYY-MM-DD", read and written as local midnight so it never shifts. */
const toDate = (key: string) => {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const fromDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function DateField({ value, onChange, minimum }: { value: string; onChange: (v: string) => void; minimum?: string }) {
  const { scheme } = useTheme();
  const c = useColors();
  const min = minimum ? toDate(minimum) : undefined;
  if (Platform.OS === "ios") {
    return (
      <View style={{ alignItems: "flex-start" }}>
        <DateTimePicker themeVariant={scheme} accentColor={c.acc} mode="date" display="compact" value={toDate(value)} minimumDate={min} onChange={(_, d) => d && onChange(fromDate(d))} />
      </View>
    );
  }
  return (
    <PickerButton
      label={toDate(value).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" })}
      icon="calendar"
      onPress={() =>
        DateTimePickerAndroid.open({ mode: "date", value: toDate(value), minimumDate: min, onChange: (e, d) => e.type === "set" && d && onChange(fromDate(d)) })
      }
    />
  );
}
