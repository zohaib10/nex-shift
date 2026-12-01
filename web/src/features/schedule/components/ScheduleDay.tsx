import type { DayAvailability } from "@/features/availability/utils/check";
import type { Shift } from "../hooks/useShifts";
import { OPEN_ROW, cellKey } from "../utils/group";
import { dayLabel, type DateKey } from "../utils/time";
import { DayPersonRow } from "./DayPersonRow";
import { DaySection } from "./DaySection";
import type { ScheduleRowData } from "./ScheduleRow";
import { ShiftChip } from "./ShiftChip";

/**
 * One day of the schedule, for phones where the week grid doesn't fit.
 * Who's working (by start time), open shifts, who's free to add, then who's off.
 */
export function ScheduleDay({
  day,
  rows,
  cells,
  tz,
  availabilityOn,
  onAdd,
  onEdit,
}: {
  day: DateKey;
  rows: ScheduleRowData[];
  cells: Map<string, Shift[]>;
  tz: string;
  availabilityOn: (rowId: string, day: DateKey) => DayAvailability;
  onAdd: (rowId: string, day: DateKey) => void;
  onEdit: (shift: Shift) => void;
}) {
  const shiftsOf = (rowId: string) =>
    [...(cells.get(cellKey(rowId, day)) ?? [])].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const people = rows.filter((r) => r.id !== OPEN_ROW);
  const openRow = rows.find((r) => r.id === OPEN_ROW);

  const working = people
    .filter((r) => shiftsOf(r.id).length > 0)
    .sort((a, b) => shiftsOf(a.id)[0].startsAt.localeCompare(shiftsOf(b.id)[0].startsAt));
  const rest = people.filter((r) => shiftsOf(r.id).length === 0);
  const free = rest.filter((r) => availabilityOn(r.id, day).kind !== "off");
  const off = rest.filter((r) => availabilityOn(r.id, day).kind === "off");

  const person = (r: ScheduleRowData) => (
    <DayPersonRow key={r.id} row={r} availability={availabilityOn(r.id, day)} onAdd={() => onAdd(r.id, day)}>
      {shiftsOf(r.id).map((s) => <ShiftChip key={s.id} shift={s} tz={tz} onClick={() => onEdit(s)} />)}
    </DayPersonRow>
  );

  return (
    <div className="flex flex-col gap-[12px]">
      <div className="text-[0.84rem] font-[600] tracking-[-0.02em] text-tx">{dayLabel(day)}</div>

      <DaySection title="Working" count={working.length} empty="No one is scheduled yet.">
        {working.map(person)}
      </DaySection>

      {openRow && (
        <DaySection title="Open shifts" count={shiftsOf(OPEN_ROW).length}>
          <DayPersonRow
            row={{ ...openRow, label: "Not assigned yet", detail: null }}
            availability={{ kind: "any" }}
            onAdd={() => onAdd(OPEN_ROW, day)}
          >
            {shiftsOf(OPEN_ROW).map((s) => <ShiftChip key={s.id} shift={s} tz={tz} onClick={() => onEdit(s)} />)}
          </DayPersonRow>
        </DaySection>
      )}

      {free.length > 0 && (
        <DaySection title="Available" count={free.length}>
          {free.map(person)}
        </DaySection>
      )}

      {off.length > 0 && (
        <details className="group bg-surf border border-brd rounded-[14px] overflow-hidden">
          <summary className="list-none cursor-pointer px-[14px] py-[10px] flex items-center justify-between text-[0.7rem] font-[600] uppercase tracking-[0.07em] text-tx3">
            <span>Unavailable · {off.length}</span>
            <span className="normal-case tracking-normal font-[500] group-open:hidden">Show</span>
            <span className="normal-case tracking-normal font-[500] hidden group-open:inline">Hide</span>
          </summary>
          <div className="border-t border-brd">{off.map(person)}</div>
        </details>
      )}
    </div>
  );
}
