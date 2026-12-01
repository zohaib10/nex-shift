import type { DateKey, WeekDay } from "../utils/time";

/** The week as seven tappable days, for the phone schedule. A dot marks days with shifts. */
export function DayStrip({
  days,
  selected,
  shiftCount,
  onSelect,
}: {
  days: WeekDay[];
  selected: DateKey;
  shiftCount: (day: DateKey) => number;
  onSelect: (day: DateKey) => void;
}) {
  return (
    <div className="grid grid-cols-7 gap-[4px] mb-[12px]" role="tablist" aria-label="Day">
      {days.map((d) => {
        const active = d.key === selected;
        const count = shiftCount(d.key);
        return (
          <button
            key={d.key}
            type="button"
            role="tab"
            aria-selected={active}
            aria-label={`${d.dayName} ${d.dayNum}, ${count} shift${count === 1 ? "" : "s"}`}
            onClick={() => onSelect(d.key)}
            className={`flex flex-col items-center gap-[2px] py-[7px] rounded-[10px] border cursor-pointer transition-colors ${
              active ? "bg-acc border-acc text-[#07090E]" : "bg-surf border-brd hover:bg-surf2"
            }`}
          >
            <span className={`text-[0.58rem] font-[600] uppercase tracking-[0.07em] ${active ? "" : "text-tx3"}`}>{d.dayName}</span>
            <span className={`text-[0.92rem] font-[600] leading-none ${active ? "" : d.isToday ? "text-acc" : "text-tx"}`}>{d.dayNum}</span>
            <span
              className={`w-[4px] h-[4px] rounded-full ${count === 0 ? "invisible" : active ? "bg-[#07090E]" : "bg-tx3"}`}
            />
          </button>
        );
      })}
    </div>
  );
}
