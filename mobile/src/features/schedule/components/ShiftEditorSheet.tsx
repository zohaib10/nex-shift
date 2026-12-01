import * as React from "react";
import { View } from "react-native";
import { apiErrorMessage } from "@/lib/api";
import type { Availability } from "@/features/availability/hooks/useAvailability";
import { availabilityProblem } from "@/features/availability/utils/check";
import type { Position } from "@/features/positions/hooks/usePositions";
import { Button } from "@/components/ui/Button";
import { DateField } from "@/components/ui/DateField";
import { Field } from "@/components/ui/Field";
import { OptionPicker } from "@/components/ui/OptionPicker";
import { Sheet } from "@/components/ui/Sheet";
import { ErrorText } from "@/components/ui/States";
import { Text } from "@/components/ui/Text";
import { TextField } from "@/components/ui/TextField";
import { TimeField } from "@/components/ui/TimeField";
import { useColors } from "@/theme/useColors";
import type { RosterMember } from "../hooks/useRoster";
import { useCancelShift, useCreateShift, useDeleteShift, useSetNoShow, useUpdateShift, type Shift, type ShiftInput } from "../hooks/useShifts";
import { shiftState } from "../utils/state";
import { addDays, dateKeyIn, formatHours, hoursBetween, timeIn, zonedToUtc, type DateKey } from "../utils/time";
import { ShiftStateBadge } from "./ShiftStateBadge";

/** What the sheet is open for: a new shift on a day (maybe for someone), or an existing one. */
export type ShiftTarget = { kind: "new"; day: DateKey; userId: string | null } | { kind: "edit"; shift: Shift };

const fullName = (m: { firstName: string; lastName: string }) => `${m.firstName} ${m.lastName}`.trim() || "Unnamed";

/** Add or edit a shift. Same rules as web's ShiftForm: positions limit who can take it; availability warns, never blocks. */
export function ShiftEditorSheet({
  target,
  onClose,
  orgId,
  locationId,
  tz,
  roster,
  positions,
  availability,
}: {
  target: ShiftTarget;
  onClose: () => void;
  orgId: string;
  locationId: string;
  tz: string;
  roster: RosterMember[];
  positions: Position[];
  availability: Map<string, Availability>;
}) {
  const c = useColors();
  const existing = target.kind === "edit" ? target.shift : null;
  const [day, setDay] = React.useState(existing ? dateKeyIn(existing.startsAt, tz) : target.kind === "new" ? target.day : "");
  const [start, setStart] = React.useState(existing ? timeIn(existing.startsAt, tz) : "09:00");
  const [end, setEnd] = React.useState(existing ? timeIn(existing.endsAt, tz) : "17:00");
  const [userId, setUserId] = React.useState<string | null>(existing ? existing.userId : target.kind === "new" ? target.userId : null);
  const [positionId, setPositionId] = React.useState<string | null>(existing?.positionId ?? defaultPosition(roster, target.kind === "new" ? target.userId : null));
  const [notes, setNotes] = React.useState(existing?.notes ?? "");
  const [confirm, setConfirm] = React.useState<"delete" | "cancel" | null>(null);

  const create = useCreateShift(orgId);
  const update = useUpdateShift(orgId);
  const remove = useDeleteShift(orgId);
  const cancel = useCancelShift(orgId);
  const noShow = useSetNoShow(orgId);
  const pending = create.isPending || update.isPending || remove.isPending || cancel.isPending || noShow.isPending;
  const error = create.error ?? update.error ?? remove.error ?? cancel.error ?? noShow.error;

  const now = new Date();
  const state = existing ? shiftState(existing, now) : null;
  const readOnly = state === "cancelled";
  const canCancel = existing?.status === "published" && new Date(existing.endsAt) > now;
  const canMarkNoShow = existing?.status === "published" && !!existing.userId && new Date(existing.startsAt) <= now;

  const overnight = end <= start;
  const startsAt = zonedToUtc(day, start, tz).toISOString();
  const endsAt = zonedToUtc(overnight ? addDays(day, 1) : day, end, tz).toISOString();

  const eligible = positionId ? roster.filter((m) => m.positions.some((p) => p.id === positionId)) : roster;
  const assignee = roster.find((m) => m.userId === userId);
  const assigneeUnqualified = !!assignee && !eligible.includes(assignee);
  const problemFor = (id: string) => availabilityProblem(availability.get(id), startsAt, endsAt, tz);
  const warning = userId && !assigneeUnqualified ? problemFor(userId) : null;

  function changePosition(id: string | null) {
    setPositionId(id);
    if (id && assignee && !assignee.positions.some((p) => p.id === id)) setUserId(null);
  }
  function changePerson(id: string | null) {
    setUserId(id);
    if (!positionId) setPositionId(defaultPosition(roster, id));
  }
  function save() {
    const input: ShiftInput = { userId, positionId, startsAt, endsAt, notes: notes.trim() || null };
    if (existing) update.mutate({ shiftId: existing.id, ...input }, { onSuccess: onClose });
    else create.mutate({ locationId, ...input }, { onSuccess: onClose });
  }

  const info = !existing || !state
    ? null
    : state === "draft" ? "Staff can't see it until you publish the week."
    : state === "cancelled" ? "This shift was cancelled. The assignee sees it crossed out."
    : state === "no_show" ? "Marked as a no-show. It doesn't count toward hours worked."
    : existing.responseStatus === "pending" ? "It's outside their availability, so they've been asked to accept or decline."
    : existing.responseStatus === "declined" && existing.declinedBy ? `${existing.declinedBy.firstName} declined this shift, so it's open again.`
    : "Published: changes show on their schedule right away.";

  return (
    <Sheet
      visible
      onClose={onClose}
      title={existing ? "Edit shift" : "Add shift"}
      footer={!readOnly && <Button label={existing ? "Save changes" : "Add shift"} onPress={save} loading={create.isPending || update.isPending} disabled={pending} />}
    >
      {existing && state && info && (
        <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-start", backgroundColor: c.surf2, borderRadius: 10, padding: 10 }}>
          <ShiftStateBadge state={state} />
          <Text variant="small" color="tx2" style={{ flex: 1 }}>{info}</Text>
        </View>
      )}

      <View pointerEvents={readOnly ? "none" : "auto"} style={{ gap: 16, opacity: readOnly ? 0.6 : 1 }}>
        <Field label="Date"><DateField value={day} onChange={setDay} /></Field>
        <View style={{ gap: 6 }}>
          <View style={{ flexDirection: "row", gap: 12 }}>
            <View style={{ flex: 1 }}><Field label="Start"><TimeField value={start} onChange={setStart} /></Field></View>
            <View style={{ flex: 1 }}><Field label="End"><TimeField value={end} onChange={setEnd} /></Field></View>
          </View>
          <Text variant="caption" color="tx3">{formatHours(hoursBetween(startsAt, endsAt))}{overnight ? " · ends the next day" : ""}</Text>
        </View>
        <Field label="Position">
          <OptionPicker
            title="Position"
            value={positionId ?? ""}
            onChange={(v) => changePosition(v || null)}
            options={[{ value: "", label: "No position" }, ...positions.map((p) => ({ value: p.id, label: p.name }))]}
          />
        </Field>
        <Field
          label="Assigned to"
          hint={positionId && eligible.length === 0 ? "No one is set up for this position yet. Assign positions on the web's Team page." : !userId ? "Left open, it shows under Open shifts." : null}
        >
          <OptionPicker
            title="Assigned to"
            value={assigneeUnqualified ? "" : (userId ?? "")}
            onChange={(v) => changePerson(v || null)}
            options={[
              { value: "", label: "Open shift (nobody yet)" },
              ...eligible.map((m) => {
                const problem = problemFor(m.userId);
                return { value: m.userId, label: fullName(m), detail: problem ?? undefined, warn: !!problem };
              }),
            ]}
          />
        </Field>
        {warning && (
          <View style={{ backgroundColor: c.amberBg, borderRadius: 10, padding: 10 }}>
            <Text variant="small" color="amber">{warning}. {assignee?.firstName || "They"} will be asked to accept or decline this shift when it&apos;s published.</Text>
          </View>
        )}
        <Field label="Notes">
          <TextField value={notes} onChangeText={setNotes} maxLength={500} multiline placeholder="Optional, e.g. covering for Sam" />
        </Field>
      </View>

      <ErrorText message={error ? apiErrorMessage(error, "Couldn't save the shift.") : null} />

      {existing && (
        <View style={{ gap: 8, alignItems: "flex-start" }}>
          {canMarkNoShow && (
            <Button size="sm" variant="secondary" label={existing.noShowAt ? "Undo no-show" : "Mark as no-show"} disabled={pending}
              onPress={() => noShow.mutate({ shiftId: existing.id, noShow: !existing.noShowAt }, { onSuccess: onClose })} />
          )}
          {canCancel && (
            <Button size="sm" variant={confirm === "cancel" ? "danger" : "secondary"} label={confirm === "cancel" ? "Tap again to cancel this shift" : "Cancel shift"} disabled={pending} loading={cancel.isPending}
              onPress={() => (confirm === "cancel" ? cancel.mutate({ shiftId: existing.id }, { onSuccess: onClose }) : setConfirm("cancel"))} />
          )}
          <Button size="sm" variant={confirm === "delete" ? "danger" : "secondary"} label={confirm === "delete" ? "Tap again to delete this shift" : "Delete shift"} disabled={pending} loading={remove.isPending}
            onPress={() => (confirm === "delete" ? remove.mutate({ shiftId: existing.id }, { onSuccess: onClose }) : setConfirm("delete"))} />
          {confirm === "delete" && existing.status === "published" && (
            <Text variant="caption" color="tx3">It disappears from their schedule without showing as cancelled.{canCancel ? " Cancel it instead to let them know." : ""}</Text>
          )}
        </View>
      )}
    </Sheet>
  );
}

/** Someone with exactly one position gets it picked for them. */
function defaultPosition(roster: RosterMember[], userId: string | null): string | null {
  const positions = roster.find((m) => m.userId === userId)?.positions ?? [];
  return positions.length === 1 ? positions[0].id : null;
}
