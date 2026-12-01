import type * as React from "react";

/** A heading with a count over a grid of request cards. Renders nothing when empty. */
export function RequestsSection({ title, hint, count, children }: { title: string; hint?: string; count: number; children: React.ReactNode }) {
  if (count === 0) return null;
  return (
    <section className="mb-[22px]">
      <div className="mb-[10px]">
        <div className="text-[0.92rem] font-[600] tracking-[-0.02em] text-tx">
          {title} <span className="text-tx3 font-[500]">· {count}</span>
        </div>
        {hint && <div className="text-[0.7rem] text-tx2">{hint}</div>}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-[11px] items-start">{children}</div>
    </section>
  );
}
