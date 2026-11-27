import { Plus } from "lucide-react";
import { Switch } from "@/components/ui/Switch";
import type { DraftRange } from "../utils/draft";
import { TimeRangeRow } from "./TimeRangeRow";

const MAX_RANGES = 3;

/** One weekday: available or not, and the hours if so. */
export function WeekdayRow({
  name,
  ranges,
  error,
  onChange,
}: {
  name: string;
  ranges: DraftRange[];
  error: string | null;
  onChange: (ranges: DraftRange[]) => void;
}) {
  const available = ranges.length > 0;
  const last = ranges[ranges.length - 1];

  return (
    <div className="flex flex-wrap items-start gap-x-[14px] gap-y-[8px] px-[17px] py-[11px] border-t border-brd first:border-none">
      <div className="flex items-center gap-[10px] w-[140px] h-[36px]">
        <Switch label={`Available on ${name}`} checked={available} onChange={(on) => onChange(on ? [{ start: "09:00", end: "17:00" }] : [])} />
        <span className={`text-[0.84rem] font-[600] ${available ? "text-tx" : "text-tx3"}`}>{name}</span>
      </div>
      <div className="flex-1 min-w-[280px] flex flex-col gap-[6px]">
        {available ? (
          <>
            {ranges.map((r, i) => (
              <TimeRangeRow
                key={i}
                range={r}
                onChange={(next) => onChange(ranges.map((x, j) => (j === i ? next : x)))}
                onRemove={() => onChange(ranges.filter((_, j) => j !== i))}
              />
            ))}
            {ranges.length < MAX_RANGES && (
              <button
                type="button"
                // A split shift usually picks up later the same day.
                onClick={() => onChange([...ranges, { start: last.end === "00:00" ? "18:00" : last.end, end: "00:00" }])}
                className="self-start flex items-center gap-[4px] text-[0.74rem] font-[500] text-acc bg-transparent border-none cursor-pointer hover:opacity-75 p-0"
              >
                <Plus className="w-[12px] h-[12px]" strokeWidth={2.5} /> Add hours
              </button>
            )}
            {error && <p className="text-[0.72rem] text-red-500">{error}</p>}
          </>
        ) : (
          <span className="text-[0.8rem] text-tx3 leading-[36px]">Not available</span>
        )}
      </div>
    </div>
  );
}
