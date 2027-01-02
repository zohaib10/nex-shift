import Link from "next/link";
import type { ElementType } from "react";
import type { Comparison } from "../utils/format";
import { InfoTip } from "./InfoTip";

const TONE = { good: "text-acc", bad: "text-red", neutral: "text-tx2" } as const;

/** One headline figure, how it compares with the period before, and what it means. */
export function KpiCard({
  icon: Icon,
  label,
  value,
  comparison,
  hint,
  note,
  href,
}: {
  icon: ElementType;
  label: string;
  /** Already formatted; "Not configured" / "Not available" when it can't be worked out. */
  value: string;
  /** undefined: this card doesn't compare; null: nothing to compare with. */
  comparison?: Comparison | null;
  hint: string;
  /** A line under the value instead of (or besides) the comparison. */
  note?: string;
  href?: string;
}) {
  const muted = /^Not /.test(value);
  return (
    <div className="bg-surf border border-brd rounded-[12px] p-[14px_15px] md:p-[16px_17px] min-w-0">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-[5px] min-w-0">
          <span className="text-[0.76rem] font-[500] text-tx2 truncate">{label}</span>
          <InfoTip text={hint} />
        </div>
        <Icon className="w-[15px] h-[15px] text-acc shrink-0" strokeWidth={2} aria-hidden="true" />
      </div>
      <div className={`mt-[8px] font-[650] tracking-[-0.03em] leading-none ${muted ? "text-[1.05rem] text-tx3" : "text-[1.55rem] md:text-[1.75rem] text-tx"}`}>
        {value}
      </div>
      {comparison !== undefined && (
        <div className={`mt-[7px] text-[0.72rem] ${comparison ? TONE[comparison.tone] : "text-tx3"}`}>
          {comparison ? comparison.text : "No comparison available"}
        </div>
      )}
      {note && <div className="mt-[4px] text-[0.72rem] text-tx3">{note}</div>}
      {href && (
        <Link href={href} className="mt-[6px] inline-block text-[0.72rem] font-medium text-acc hover:underline">
          Review in Schedule
        </Link>
      )}
    </div>
  );
}
