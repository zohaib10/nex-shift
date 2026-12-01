import * as React from "react";
import { Pressable, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useQueryClient } from "@tanstack/react-query";
import type { OrgLocation } from "@/context/OrgContext";
import { useAuth } from "@/context/AuthContext";
import { apiErrorMessage } from "@/lib/api";
import { useLocationAvailability } from "@/features/availability/hooks/useLocationAvailability";
import { dayAvailability } from "@/features/availability/utils/check";
import { usePositions } from "@/features/positions/hooks/usePositions";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Screen } from "@/components/ui/Screen";
import { ErrorText, Loading } from "@/components/ui/States";
import { Text } from "@/components/ui/Text";
import { useColors } from "@/theme/useColors";
import { useRoster } from "../hooks/useRoster";
import { usePublishShifts, useShifts, type Shift } from "../hooks/useShifts";
import { OPEN_ROW, cellKey, groupByCell } from "../utils/group";
import { buildRows, type ScheduleRow } from "../utils/rows";
import { addDays, dateKeyIn, dayLabel, locationTimeZone, startOfWeek, weekDays, weekLabel, weekRange, type DateKey } from "../utils/time";
import { DayPersonRow } from "./DayPersonRow";
import { DaySection } from "./DaySection";
import { DayStrip } from "./DayStrip";
import { PeriodNav } from "./PeriodNav";
import { ShiftChip } from "./ShiftChip";
import { ShiftEditorSheet, type ShiftTarget } from "./ShiftEditorSheet";

/**
 * A manager's location, one day at a time: who's working (by start time),
 * open shifts, who's free to add, and who's off. The week is still the unit
 * for loading and publishing. Mirrors web's ScheduleBoard + ScheduleDay.
 */
export function ScheduleDayBoard({ orgId, location }: { orgId: string; location: OrgLocation }) {
  const c = useColors();
  const qc = useQueryClient();
  const { profile } = useAuth();
  const tz = locationTimeZone(location);
  const today = dateKeyIn(new Date(), tz);
  const [day, setDay] = React.useState<DateKey>(today);
  const [target, setTarget] = React.useState<ShiftTarget | null>(null);
  const [showOff, setShowOff] = React.useState(false);
  const monday = startOfWeek(day);

  const range = weekRange(monday, tz);
  const { data: shifts = [], isLoading, error } = useShifts(orgId, range, location.id);
  const { data: roster = [] } = useRoster(orgId, location.id);
  const { data: positions = [] } = usePositions(orgId);
  const { data: availabilityRows = [] } = useLocationAvailability(orgId, location.id, monday, addDays(monday, 6));
  const publish = usePublishShifts(orgId);
  const availability = new Map(availabilityRows.map((a) => [a.userId, a]));

  const days = weekDays(monday, today);
  const cells = groupByCell(shifts, tz);
  const drafts = shifts.filter((s) => s.status === "draft").length;
  const rows = buildRows(roster, shifts, profile?.id ?? null);
  const availabilityOn = (rowId: string) => dayAvailability(availability.get(rowId), day);
  const shiftsOf = (rowId: string) => [...(cells.get(cellKey(rowId, day)) ?? [])].sort((a, b) => a.startsAt.localeCompare(b.startsAt));

  const people = rows.filter((r) => r.id !== OPEN_ROW);
  const openRow = rows.find((r) => r.id === OPEN_ROW)!;
  const working = people.filter((r) => shiftsOf(r.id).length > 0).sort((a, b) => shiftsOf(a.id)[0].startsAt.localeCompare(shiftsOf(b.id)[0].startsAt));
  const rest = people.filter((r) => shiftsOf(r.id).length === 0);
  const free = rest.filter((r) => availabilityOn(r.id).kind !== "off");
  const off = rest.filter((r) => availabilityOn(r.id).kind === "off");

  const edit = (s: Shift) => setTarget({ kind: "edit", shift: s });
  const add = (rowId: string) => setTarget({ kind: "new", day, userId: rowId === OPEN_ROW ? null : rowId });
  const person = (r: ScheduleRow, i: number) => (
    <DayPersonRow key={r.id} row={r} availability={availabilityOn(r.id)} onAdd={() => add(r.id)} first={i === 0}>
      {shiftsOf(r.id).length > 0 && <View style={{ gap: 6 }}>{shiftsOf(r.id).map((s) => <ShiftChip key={s.id} shift={s} tz={tz} onPress={() => edit(s)} />)}</View>}
    </DayPersonRow>
  );

  return (
    <Screen onRefresh={() => qc.invalidateQueries({ queryKey: ["shifts", orgId] })}>
      <PeriodNav label={weekLabel(monday)} onPrev={() => setDay(addDays(day, -7))} onNext={() => setDay(addDays(day, 7))} onToday={() => setDay(today)} />
      <Button
        label={drafts > 0 ? `Publish ${drafts} draft${drafts === 1 ? "" : "s"}` : publish.isSuccess ? "Published" : "All published"}
        icon="send"
        size="sm"
        disabled={drafts === 0}
        loading={publish.isPending}
        onPress={() => publish.mutate({ locationId: location.id, ...range })}
      />
      <ErrorText message={publish.error ? apiErrorMessage(publish.error, "Couldn't publish.") : null} />
      <DayStrip days={days} selected={day} onSelect={setDay} shiftCount={(d) => shifts.filter((s) => s.status !== "cancelled" && dateKeyIn(s.startsAt, tz) === d).length} />
      <Text variant="heading">{dayLabel(day)}</Text>

      <ErrorText message={error ? apiErrorMessage(error, "Couldn't load shifts.") : null} />
      {isLoading ? (
        <Loading />
      ) : (
        <>
          <DaySection title="Working" count={working.length} empty="No one is scheduled yet.">{working.map(person)}</DaySection>
          <DaySection title="Open shifts" count={shiftsOf(OPEN_ROW).length}>
            <DayPersonRow row={{ ...openRow, label: "Not assigned yet", note: null }} availability={{ kind: "any" }} onAdd={() => add(OPEN_ROW)} first>
              {shiftsOf(OPEN_ROW).length > 0 && <View style={{ gap: 6 }}>{shiftsOf(OPEN_ROW).map((s) => <ShiftChip key={s.id} shift={s} tz={tz} onPress={() => edit(s)} />)}</View>}
            </DayPersonRow>
          </DaySection>
          {free.length > 0 && <DaySection title="Available" count={free.length}>{free.map(person)}</DaySection>}
          {off.length > 0 && (
            <Card padded={false}>
              <Pressable onPress={() => setShowOff(!showOff)} style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 14, paddingVertical: 11 }}>
                <Text variant="eyebrow" color="tx3">Unavailable · {off.length}</Text>
                <Feather name={showOff ? "chevron-up" : "chevron-down"} size={16} color={c.tx3} />
              </Pressable>
              {showOff && <View style={{ borderTopWidth: 1, borderTopColor: c.brd }}>{off.map(person)}</View>}
            </Card>
          )}
          {roster.filter((m) => m.role !== "admin").length === 0 && (
            <Text variant="small" color="tx3">No one works at {location.name} yet. Invite staff from the web, or add open shifts for now.</Text>
          )}
          <Text variant="caption" color="tx3">Times are in {tz.replace(/_/g, " ")}. Dashed shifts are drafts staff can&apos;t see until you publish.</Text>
        </>
      )}

      {target && (
        <ShiftEditorSheet
          key={target.kind === "edit" ? target.shift.id : `new-${target.day}-${target.userId}`}
          target={target}
          onClose={() => setTarget(null)}
          orgId={orgId}
          locationId={location.id}
          tz={tz}
          roster={roster}
          positions={positions}
          availability={availability}
        />
      )}
    </Screen>
  );
}
