import { Plus } from "lucide-react";
import type { DayAvailability } from "@/features/availability/utils/check";
import { formatWindows } from "@/lib/weekly-hours/minutes";
import type { Shift } from "../hooks/useShifts";
import { ShiftChip } from "./ShiftChip";

/** One person on one day: their shifts, and a + to add another. */
export function ScheduleCell({
  shifts,
  tz,
  isToday,
  availability,
  onAdd,
  onEdit,
}: {
  shifts: Shift[];
  tz: string;
  isToday: boolean;
  availability: DayAvailability;
  onAdd: () => void;
  onEdit: (shift: Shift) => void;
}) {
  return (
    <div
      className={`group min-h-[56px] p-[5px] border-l border-brd flex flex-col gap-[4px] ${isToday ? "bg-acc-bg/40" : ""}`}
      style={
        availability.kind === "off"
          ? { backgroundImage: "repeating-linear-gradient(135deg, transparent 0 6px, var(--color-brd) 6px 7px)" }
          : undefined
      }
    >
      {availability.kind === "off" && (
        <div className="text-[0.6rem] font-[600] text-tx3 truncate" title={availability.date?.note ?? undefined}>
          {availability.date ? `Off${availability.date.note ? ` · ${availability.date.note}` : ""}` : "Unavailable"}
        </div>
      )}
      {availability.kind === "hours" && (
        <div className="text-[0.6rem] text-tx3 truncate tabular-nums" title="Available">{formatWindows(availability.windows)}</div>
      )}
      {shifts.map((s) => <ShiftChip key={s.id} shift={s} tz={tz} onClick={() => onEdit(s)} />)}
      <button
        type="button"
        onClick={onAdd}
        aria-label="Add shift"
        className="w-full flex-1 min-h-[22px] rounded-[6px] border border-dashed border-brd2 bg-transparent flex items-center justify-center text-tx3 hover:text-acc hover:border-acc cursor-pointer transition-all opacity-0 group-hover:opacity-100 focus:opacity-100 [@media(hover:none)]:opacity-100"
      >
        <Plus className="w-[12px] h-[12px]" strokeWidth={2.5} />
      </button>
    </div>
  );
}
