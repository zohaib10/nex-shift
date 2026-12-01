import { Plus } from "lucide-react";
import type * as React from "react";
import type { DayAvailability } from "@/features/availability/utils/check";
import { formatWindows } from "@/lib/weekly-hours/minutes";
import type { ScheduleRowData } from "./ScheduleRow";

/** One person (or Open shifts) on the phone schedule's day: who, when they're free, their shifts, and a + to add one. */
export function DayPersonRow({
  row,
  availability,
  onAdd,
  children,
}: {
  row: ScheduleRowData;
  availability: DayAvailability;
  onAdd: () => void;
  /** Their shifts that day. */
  children?: React.ReactNode;
}) {
  const free =
    availability.kind === "off"
      ? availability.date
        ? `Off${availability.date.note ? ` · ${availability.date.note}` : ""}`
        : "Unavailable"
      : availability.kind === "hours"
        ? `Available ${formatWindows(availability.windows)}`
        : null;
  return (
    <div className="px-[14px] py-[10px] border-t border-brd first:border-t-0">
      <div className="flex items-center gap-[10px]">
        <div className="flex-1 min-w-0">
          <div className="text-[0.82rem] font-[600] text-tx truncate">{row.label}</div>
          <div className="flex flex-wrap items-center gap-[3px] mt-[3px]">
            {row.detail}
            {free && <span className="text-[0.64rem] text-tx3 tabular-nums">{free}</span>}
          </div>
        </div>
        <button
          type="button"
          onClick={onAdd}
          aria-label={`Add shift for ${row.label}`}
          className="w-[32px] h-[32px] shrink-0 rounded-[8px] border border-dashed border-brd2 bg-transparent flex items-center justify-center text-tx3 hover:text-acc hover:border-acc cursor-pointer transition-colors"
        >
          <Plus className="w-[14px] h-[14px]" strokeWidth={2.5} />
        </button>
      </div>
      {children && <div className="flex flex-col gap-[5px] mt-[8px]">{children}</div>}
    </div>
  );
}
