import { fmtHours, fmtRange } from "../utils/format";

export interface HoursPoint {
  from: string;
  to: string;
  previousFrom: string;
  previousTo: string;
  current: number;
  previous: number;
}

/** The hover card for Scheduled hours over time. */
export function HoursTooltip({ active, payload }: { active?: boolean; payload?: { payload: HoursPoint }[] }) {
  const p = payload?.[0]?.payload;
  if (!active || !p) return null;
  const diff = Math.round((p.current - p.previous) * 10) / 10;
  return (
    <div className="rounded-[8px] border border-brd2 bg-surf2 p-[9px_11px] text-[0.74rem] shadow-lg">
      <div className="font-[600] text-tx mb-[4px]">{fmtRange(p.from, p.to)}</div>
      <div className="flex items-center gap-2 text-tx2">
        <span className="w-[8px] h-[8px] rounded-full bg-acc" /> {fmtHours(p.current)}
      </div>
      <div className="flex items-center gap-2 text-tx3">
        <span className="w-[8px] h-[8px] rounded-full bg-tx3" /> {fmtHours(p.previous)} ({fmtRange(p.previousFrom, p.previousTo)})
      </div>
      <div className="mt-[3px] text-tx3">
        {diff === 0 ? "No difference" : `${diff > 0 ? "+" : "−"}${fmtHours(Math.abs(diff))} vs previous`}
      </div>
    </div>
  );
}
