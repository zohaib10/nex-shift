import * as React from "react";
import { Pressable, View } from "react-native";
import { Feather } from "@expo/vector-icons";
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
  // One day open at a time, so the whole week fits on screen.
  const [expanded, setExpanded] = React.useState<number | null>(null);
  const save = useSetWeeklyAvailability();
  const errors = week.map(dayError);
  const dirty = !availability.isSet || JSON.stringify(week) !== JSON.stringify(saved);

  return (
    <Card padded={false}>
      <View style={{ paddingHorizontal: 14, paddingTop: 12, paddingBottom: 10, gap: 4, borderBottomWidth: 1, borderBottomColor: c.divider }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <Text variant="heading">Weekly hours</Text>
          {/* Says which days it changes: Monday's hours go to Tuesday through Friday. */}
          <Pressable
            onPress={() => setWeek(week.map((ranges, i) => (i > 0 && i < 5 ? week[0].map((r) => ({ ...r })) : ranges)))}
            accessibilityRole="button"
            accessibilityLabel="Copy Monday's hours to Tuesday through Friday"
            hitSlop={8}
            style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 5, minHeight: 32, opacity: pressed ? 0.6 : 1 })}
          >
            <Feather name="copy" size={13} color={c.acc} />
            <Text variant="small" color="acc" weight="600">Copy Mon to Tue–Fri</Text>
          </Pressable>
        </View>
        <Text variant="caption" color="tx2">Times are at the clinic you&apos;re scheduled at. Tap a day to edit it.</Text>
        {!availability.isSet && (
          <Text variant="caption" color="tx2" style={{ backgroundColor: c.surf2, padding: 9, borderRadius: 8 }}>
            You haven&apos;t set your availability yet, so managers see you as available any time. Adjust these hours and save.
          </Text>
        )}
      </View>
      {WEEKDAY_NAMES.map((name, i) => (
        <WeekdayHoursRow
          key={name}
          name={name}
          ranges={week[i]}
          error={errors[i]}
          first={i === 0}
          expanded={expanded === i}
          onToggleExpanded={(open) => setExpanded((open ?? expanded !== i) ? i : null)}
          onChange={(r) => setWeek(week.map((d, j) => (j === i ? r : d)))}
        />
      ))}
      <View style={{ padding: 14, gap: 8, borderTopWidth: 1, borderTopColor: c.divider }}>
        <ErrorText message={save.error ? apiErrorMessage(save.error, "Couldn't save your hours.") : null} />
        <Button label="Save availability" onPress={() => save.mutate(toWindows(week))} loading={save.isPending} disabled={!dirty || errors.some(Boolean)} />
      </View>
    </Card>
  );
}
