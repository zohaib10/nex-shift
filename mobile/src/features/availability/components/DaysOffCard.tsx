import * as React from "react";
import { Pressable, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { apiErrorMessage } from "@/lib/api";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { DateField } from "@/components/ui/DateField";
import { ErrorText } from "@/components/ui/States";
import { Text } from "@/components/ui/Text";
import { TextField } from "@/components/ui/TextField";
import { useColors } from "@/theme/useColors";
import { browserTimeZone, dateKeyIn, dayLabel } from "@/features/schedule/utils/time";
import { useAddUnavailableDate, useRemoveUnavailableDate, type UnavailableDate } from "../hooks/useAvailability";

/** Whole days you can't work, whatever your weekly hours say. Mirrors web's UnavailableDates. */
export function DaysOffCard({ dates }: { dates: UnavailableDate[] }) {
  const c = useColors();
  const today = dateKeyIn(new Date(), browserTimeZone());
  const [date, setDate] = React.useState(today);
  const [note, setNote] = React.useState("");
  const add = useAddUnavailableDate();
  const remove = useRemoveUnavailableDate();

  return (
    <Card padded={false}>
      <View style={{ padding: 14, borderBottomWidth: 1, borderBottomColor: c.brd }}>
        <Text variant="heading">Days off</Text>
        <Text variant="caption" color="tx2">Specific dates you can&apos;t work, whatever your weekly hours say.</Text>
      </View>
      {dates.length === 0 ? (
        <Text variant="small" color="tx3" style={{ padding: 14 }}>No upcoming days off.</Text>
      ) : (
        dates.map((d, i) => (
          <View key={d.id} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingVertical: 11, borderTopWidth: i ? 1 : 0, borderTopColor: c.brd }}>
            <View style={{ flex: 1 }}>
              <Text weight="600">{dayLabel(d.date)}</Text>
              {d.note && <Text variant="caption" color="tx2">{d.note}</Text>}
            </View>
            <Pressable onPress={() => remove.mutate({ id: d.id })} disabled={remove.isPending} accessibilityLabel={`Remove ${dayLabel(d.date)}`} hitSlop={8}>
              <Feather name="trash-2" size={16} color={c.tx3} />
            </Pressable>
          </View>
        ))
      )}
      <View style={{ padding: 14, gap: 10, borderTopWidth: 1, borderTopColor: c.brd }}>
        <DateField value={date} onChange={setDate} minimum={today} />
        <TextField value={note} onChangeText={setNote} maxLength={200} placeholder="Note (optional)" />
        <ErrorText message={add.error || remove.error ? apiErrorMessage(add.error ?? remove.error, "Something went wrong.") : null} />
        <Button size="sm" icon="plus" label="Add day off" loading={add.isPending} style={{ alignSelf: "flex-start" }}
          onPress={() => add.mutate({ date, note: note.trim() || undefined }, { onSuccess: () => setNote("") })} />
      </View>
    </Card>
  );
}
