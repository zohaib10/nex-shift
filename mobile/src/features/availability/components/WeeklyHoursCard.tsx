import * as React from "react";
import { View } from "react-native";
import { apiErrorMessage } from "@/lib/api";
import { DEFAULT_WEEK, dayError, toDraft, toWindows, type DraftWeek } from "@/lib/weekly-hours/draft";
import { WEEKDAY_NAMES } from "@/lib/weekly-hours/minutes";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ErrorText } from "@/components/ui/States";
import { Text } from "@/components/ui/Text";
import { useColors } from "@/theme/useColors";
import { useSetWeeklyAvailability, type Availability } from "../hooks/useAvailability";
import { WeekdayHoursRow } from "./WeekdayHoursRow";

/** When you can work each week. Mirrors web's WeeklyHoursForm; re-key it on the saved hours to reset after a save. */
export function WeeklyHoursCard({ availability }: { availability: Availability }) {
  const c = useColors();
  const saved = availability.isSet ? toDraft(availability.windows) : DEFAULT_WEEK;
  const [week, setWeek] = React.useState<DraftWeek>(saved);
  const save = useSetWeeklyAvailability();
  const errors = week.map(dayError);
  const dirty = !availability.isSet || JSON.stringify(week) !== JSON.stringify(saved);

  return (
    <Card padded={false}>
      <View style={{ padding: 14, gap: 8, borderBottomWidth: 1, borderBottomColor: c.brd }}>
        <Text variant="heading">Weekly hours</Text>
        <Text variant="caption" color="tx2">When you can work each week. Times are at the clinic you&apos;re scheduled at.</Text>
        <Button
          size="sm"
          variant="secondary"
          icon="copy"
          label="Copy Monday to weekdays"
          style={{ alignSelf: "flex-start" }}
          onPress={() => setWeek(week.map((ranges, i) => (i > 0 && i < 5 ? week[0].map((r) => ({ ...r })) : ranges)))}
        />
        {!availability.isSet && (
          <Text variant="caption" color="tx2" style={{ backgroundColor: c.surf2, padding: 9, borderRadius: 8 }}>
            You haven&apos;t set your availability yet, so managers see you as available any time. Adjust these hours and save.
          </Text>
        )}
      </View>
      {WEEKDAY_NAMES.map((name, i) => (
        <WeekdayHoursRow key={name} name={name} ranges={week[i]} error={errors[i]} first={i === 0} onChange={(r) => setWeek(week.map((d, j) => (j === i ? r : d)))} />
      ))}
      <View style={{ padding: 14, gap: 8, borderTopWidth: 1, borderTopColor: c.brd }}>
        <ErrorText message={save.error ? apiErrorMessage(save.error, "Couldn't save your hours.") : null} />
        <Button label={availability.isSet ? "Save hours" : "Save availability"} onPress={() => save.mutate(toWindows(week))} loading={save.isPending} disabled={!dirty || errors.some(Boolean)} />
      </View>
    </Card>
  );
}
