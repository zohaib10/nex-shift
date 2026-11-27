import { CalendarX, X } from "lucide-react";
import { dayLabel } from "@/features/schedule/utils/time";
import type { UnavailableDate } from "../hooks/useAvailability";

export function UnavailableDateRow({ date, onRemove, removing }: { date: UnavailableDate; onRemove: () => void; removing: boolean }) {
  return (
    <div className="flex items-center gap-[10px] px-[17px] py-[9px] border-t border-brd first:border-none">
      <CalendarX className="w-[14px] h-[14px] text-tx3 shrink-0" strokeWidth={2} />
      <span className="text-[0.82rem] font-[600] text-tx">{dayLabel(date.date)}, {date.date.slice(0, 4)}</span>
      {date.note && <span className="text-[0.76rem] text-tx2 truncate">{date.note}</span>}
      <span className="flex-1" />
      <button
        type="button"
        onClick={onRemove}
        disabled={removing}
        aria-label={`Remove ${dayLabel(date.date)}`}
        className="w-[26px] h-[26px] rounded-[6px] flex items-center justify-center text-tx3 hover:text-red-500 hover:bg-surf2 bg-transparent border-none cursor-pointer disabled:opacity-50"
      >
        <X className="w-[13px] h-[13px]" strokeWidth={2} />
      </button>
    </div>
  );
}
