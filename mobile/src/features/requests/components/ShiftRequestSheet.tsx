import * as React from "react";
import { View } from "react-native";
import { apiErrorMessage } from "@/lib/api";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Segmented } from "@/components/ui/Segmented";
import { Sheet } from "@/components/ui/Sheet";
import { ErrorText } from "@/components/ui/States";
import { Text } from "@/components/ui/Text";
import { TextField } from "@/components/ui/TextField";
import { TimeField } from "@/components/ui/TimeField";
import { useColors } from "@/theme/useColors";
import type { Shift } from "@/features/schedule/hooks/useShifts";
import { addDays, dateKeyIn, formatHours, hoursBetween, timeIn, zonedToUtc } from "@/features/schedule/utils/time";
import { useCreateShiftRequest, type NewShiftRequest, type ShiftRequestType } from "../hooks/useShiftRequests";
import { REQUEST_TYPE_LABEL } from "../utils/labels";
import { RequestShiftLine } from "./RequestShiftLine";
import { SwapOptionList } from "./SwapOptionList";

const HINTS: Record<ShiftRequestType, string> = {
  time_off: "You can't work it. If approved, it becomes an open shift.",
  time_change: "Ask to work different hours on the same day.",
  swap: "Trade it for a coworker's shift. They agree first, then a manager approves.",
};

/** Ask to change one of your shifts: time off, different times, or a swap. Mirrors web's ShiftRequestForm. */
export function ShiftRequestSheet({ visible, onClose, orgId, shift, tz }: { visible: boolean; onClose: () => void; orgId: string; shift: Shift; tz: string }) {
  const c = useColors();
  const [type, setType] = React.useState<ShiftRequestType>("time_off");
  const [reason, setReason] = React.useState("");
  const day = dateKeyIn(shift.startsAt, tz);
  const [start, setStart] = React.useState(timeIn(shift.startsAt, tz));
  const [end, setEnd] = React.useState(timeIn(shift.endsAt, tz));
  const [targetShiftId, setTargetShiftId] = React.useState<string | null>(null);
  const create = useCreateShiftRequest(orgId);

  // An end at or before the start runs past midnight, as in the shift form.
  const overnight = end <= start;
  const startsAt = zonedToUtc(day, start, tz).toISOString();
  const endsAt = zonedToUtc(overnight ? addDays(day, 1) : day, end, tz).toISOString();
  const unchanged = startsAt === new Date(shift.startsAt).toISOString() && endsAt === new Date(shift.endsAt).toISOString();
  const ready = type === "time_off" || (type === "time_change" && !unchanged) || (type === "swap" && !!targetShiftId);

  function submit() {
    if (!ready) return;
    const base = { shiftId: shift.id, ...(reason.trim() ? { reason: reason.trim() } : {}) };
    const body: NewShiftRequest =
      type === "time_off" ? { ...base, type } : type === "time_change" ? { ...base, type, startsAt, endsAt } : { ...base, type, targetShiftId: targetShiftId! };
    create.mutate(body, { onSuccess: onClose });
  }

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Request a change"
      footer={<Button label={type === "swap" ? "Ask to swap" : "Send request"} onPress={submit} disabled={!ready} loading={create.isPending} />}
    >
      <View style={{ backgroundColor: c.surf2, borderRadius: 12, padding: 12, gap: 4 }}>
        <Text variant="eyebrow" color="tx3">Your shift</Text>
        <RequestShiftLine shift={shift} tz={tz} />
      </View>

      <Field label="What do you need?" hint={HINTS[type]}>
        <Segmented
          options={(["time_off", "time_change", "swap"] as const).map((t) => ({ value: t, label: REQUEST_TYPE_LABEL[t] }))}
          value={type}
          onChange={setType}
        />
      </Field>

      {type === "time_change" && (
        <View style={{ gap: 6 }}>
          <View style={{ flexDirection: "row", gap: 12 }}>
            <View style={{ flex: 1 }}><Field label="Start"><TimeField value={start} onChange={setStart} /></Field></View>
            <View style={{ flex: 1 }}><Field label="End"><TimeField value={end} onChange={setEnd} /></Field></View>
          </View>
          <Text variant="caption" color="tx3">
            {unchanged ? "Pick times different from your shift." : `${formatHours(hoursBetween(startsAt, endsAt))}${overnight ? " · ends the next day" : ""}`}
          </Text>
        </View>
      )}

      {type === "swap" && (
        <Field label="Swap for">
          <SwapOptionList orgId={orgId} shiftId={shift.id} tz={tz} selected={targetShiftId} onSelect={setTargetShiftId} />
        </Field>
      )}

      <Field label="Reason">
        <TextField value={reason} onChangeText={setReason} maxLength={500} multiline placeholder="Optional, e.g. a family appointment" />
      </Field>

      <ErrorText message={create.error ? apiErrorMessage(create.error, "Couldn't send your request.") : null} />
    </Sheet>
  );
}
