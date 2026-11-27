import type { MonthTotals } from "../hooks/useMonthHistory";
import { formatHours } from "../utils/time";

/** Totals for a month of finished shifts. */
export function HistorySummary({ totals, caption }: { totals: MonthTotals; caption: string }) {
  const items = [
    { label: "Hours worked", value: formatHours(totals.hours) },
    { label: "Completed", value: String(totals.completed) },
    { label: "No-shows", value: String(totals.noShows) },
    { label: "Cancelled", value: String(totals.cancelled) },
  ];
  return (
    <div className="mb-[14px]">
      <div className="text-[0.66rem] font-[600] uppercase tracking-[0.07em] text-tx3 mb-[6px]">{caption}</div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-[10px]">
        {items.map((i) => (
          <div key={i.label} className="bg-surf border border-brd rounded-[12px] p-[12px_14px]">
            <div className="text-[0.64rem] font-[500] text-tx2 uppercase tracking-[0.05em]">{i.label}</div>
            <div className="text-[1.3rem] font-[600] tracking-[-0.03em] text-tx tabular-nums">{i.value}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
