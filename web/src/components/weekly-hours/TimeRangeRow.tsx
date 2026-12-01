import { X } from "lucide-react";
import { TimePicker } from "@/components/ui/TimePicker";
import type { DraftRange } from "@/lib/weekly-hours/draft";

export function TimeRangeRow({
  range,
  onChange,
  onRemove,
}: {
  range: DraftRange;
  onChange: (range: DraftRange) => void;
  onRemove: () => void;
}) {
  return (
    <div className="flex items-center gap-[6px]">
      <div className="flex-1 min-w-0 max-w-[130px]"><TimePicker value={range.start} onChange={(start) => onChange({ ...range, start })} /></div>
      <span className="text-tx3 text-[0.8rem]">–</span>
      <div className="flex-1 min-w-0 max-w-[130px]"><TimePicker value={range.end} onChange={(end) => onChange({ ...range, end })} /></div>
      <button
        type="button"
        onClick={onRemove}
        aria-label="Remove these hours"
        className="w-[26px] h-[26px] shrink-0 rounded-[6px] flex items-center justify-center text-tx3 hover:text-red-500 hover:bg-surf2 bg-transparent border-none cursor-pointer"
      >
        <X className="w-[13px] h-[13px]" strokeWidth={2} />
      </button>
    </div>
  );
}
