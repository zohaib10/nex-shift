import * as React from "react";
import { View } from "react-native";
import type { OrgLocation } from "@/context/OrgContext";
import { apiErrorMessage } from "@/lib/api";
import { EmptyState, ErrorText, Loading } from "@/components/ui/States";
import { Text } from "@/components/ui/Text";
import { useShifts } from "../hooks/useShifts";
import { useNow } from "../hooks/useNow";
import { addDays, browserTimeZone, dateKeyIn, dayLabel, locationTimeZone, startOfWeek, weekLabel, weekRange, type DateKey } from "../utils/time";
import { PeriodNav } from "./PeriodNav";
import { ShiftCard } from "./ShiftCard";
import { myShiftActions } from "./myShiftActions";

/** Your shifts that haven't ended, a week at a time from this week on. Mirrors web's MyShifts. */
export function MyWeekShifts({ orgId, locations, locationId }: { orgId: string; locations: OrgLocation[]; locationId: string | null }) {
  const selected = locations.find((l) => l.id === locationId);
  const tz = selected ? locationTimeZone(selected) : browserTimeZone();
  const now = useNow();
  const today = dateKeyIn(now, tz);
  const thisWeek = startOfWeek(today);
  const [monday, setMonday] = React.useState<DateKey>(thisWeek);
  const { data: weekShifts = [], isLoading, error } = useShifts(orgId, weekRange(monday, tz), locationId);

  const tzOf = (id: string) => locationTimeZone(locations.find((l) => l.id === id));
  const nameOf = (id: string) => locations.find((l) => l.id === id)?.name;
  const shifts = weekShifts.filter((s) => new Date(s.endsAt) > now);
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));

  return (
    <View style={{ gap: 12 }}>
      <PeriodNav
        label={weekLabel(monday)}
        onPrev={() => setMonday(addDays(monday, -7))}
        prevDisabled={monday <= thisWeek}
        onNext={() => setMonday(addDays(monday, 7))}
        onToday={() => setMonday(thisWeek)}
      />
      <ErrorText message={error ? apiErrorMessage(error, "Couldn't load your shifts.") : null} />
      {isLoading ? (
        <Loading />
      ) : shifts.length === 0 ? (
        <EmptyState icon="calendar" title={monday === thisWeek ? "No more shifts this week" : "No shifts this week"} hint="Finished shifts are under History." />
      ) : (
        days.map((day) => {
          const onDay = shifts.filter((s) => dateKeyIn(s.startsAt, tzOf(s.locationId)) === day);
          if (onDay.length === 0) return null;
          return (
            <View key={day} style={{ gap: 8 }}>
              <Text variant="eyebrow" color={day === today ? "acc" : "tx3"}>{day === today ? "Today · " : ""}{dayLabel(day)}</Text>
              {onDay.map((s) => (
                <ShiftCard
                  key={s.id}
                  shift={s}
                  tz={tzOf(s.locationId)}
                  locationName={locations.length > 1 ? nameOf(s.locationId) : undefined}
                  now={now}
                  actions={myShiftActions(orgId, s, tzOf(s.locationId), now)}
                />
              ))}
            </View>
          );
        })
      )}
    </View>
  );
}
