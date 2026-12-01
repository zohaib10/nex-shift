import type * as React from "react";

/** A titled card in the phone schedule's day: Working, Open shifts, Available. */
export function DaySection({ title, count, empty, children }: { title: string; count: number; empty?: string; children: React.ReactNode }) {
  return (
    <div className="bg-surf border border-brd rounded-[14px] overflow-hidden">
      <div className="px-[14px] py-[9px] border-b border-brd text-[0.7rem] font-[600] uppercase tracking-[0.07em] text-tx3">
        {title} · {count}
      </div>
      {count === 0 && empty ? <div className="px-[14px] py-[16px] text-[0.75rem] text-tx3">{empty}</div> : <div>{children}</div>}
    </div>
  );
}
