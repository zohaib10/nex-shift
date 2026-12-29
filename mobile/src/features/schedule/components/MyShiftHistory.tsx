import * as React from "react";
import { View } from "react-native";
import type { OrgLocation } from "@/context/OrgContext";
import { apiErrorMessage } from "@/lib/api";
import { Card } from "@/components/ui/Card";
import { EmptyState, ErrorText, Loading } from "@/components/ui/States";
import { Text } from "@/components/ui/Text";
import { useColors } from "@/theme/useColors";
import { PositionChip } from "@/features/positions/components/PositionChip";
import { useMonthHistory } from "../hooks/useMonthHistory";
import { useNow } from "../hooks/useNow";
import { shiftState } from "../utils/state";
import { addMonths, browserTimeZone, dateKeyIn, dayLabel, formatHours, hoursBetween, locationTimeZone, monthLabel, startOfMonth, timeRange, type DateKey } from "../utils/time";
import { PeriodNav } from "./PeriodNav";
import { ShiftStateBadge } from "./ShiftStateBadge";

/** Your finished shifts a month at a time, with hours worked. Mirrors web's ShiftHistory. */
export function MyShiftHistory({ orgId, locations, locationId }: { orgId: string; locations: OrgLocation[]; locationId: string | null }) {
  const c = useColors();
  const selected = locations.find((l) => l.id === locationId);
  const tz = selected ? locationTimeZone(selected) : browserTimeZone();
  const now = useNow();
  const thisMonth = startOfMonth(dateKeyIn(now, tz));
  const [month, setMonth] = React.useState<DateKey>(thisMonth);
  const { past, totals, isLoading, error } = useMonthHistory(orgId, locationId, month, tz, now);
  const tzOf = (id: string) => locationTimeZone(locations.find((l) => l.id === id));

  const stat = (label: string, value: string) => (
    <View style={{ flex: 1 }}>
      <Text variant="title">{value}</Text>
      <Text variant="caption" color="tx2">{label}</Text>
    </View>
  );

  return (
    <View style={{ gap: 12 }}>
      <PeriodNav unit="month" todayLabel="This month" label={monthLabel(month)} onPrev={() => setMonth(addMonths(month, -1))} onNext={() => setMonth(addMonths(month, 1))} onToday={() => setMonth(thisMonth)} />
      <Card style={{ flexDirection: "row", gap: 10 }}>
        {stat("Hours worked", formatHours(totals.hours))}
        {stat("Shifts", String(totals.completed))}
        {stat("No-shows", String(totals.noShows))}
      </Card>
      <ErrorText message={error ? apiErrorMessage(error, "Couldn't load your history.") : null} />
      {isLoading ? (
        <Loading />
      ) : past.length === 0 ? (
        <EmptyState icon="archive" title="No finished shifts" hint={`Nothing finished in ${monthLabel(month)}.`} />
      ) : (
        <Card padded={false}>
          {past.map((s, i) => {
            const z = tzOf(s.locationId);
            return (
              <View key={s.id} style={{ padding: 13, gap: 5, borderTopWidth: i ? 1 : 0, borderTopColor: c.divider }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <Text weight="600">{dayLabel(dateKeyIn(s.startsAt, z))} · {timeRange(s.startsAt, s.endsAt, z)}</Text>
                  <ShiftStateBadge state={shiftState(s, now)} />
                </View>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Text variant="caption" color="tx3">{formatHours(hoursBetween(s.startsAt, s.endsAt))}</Text>
                  {s.position && <PositionChip position={s.position} />}
                </View>
              </View>
            );
          })}
        </Card>
      )}
    </View>
  );
}
