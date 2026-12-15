import * as React from "react";

/** A red-edged settings section for irreversible actions. Children are DangerAction rows. */
export function DangerZone({ hint, children }: { hint: string; children: React.ReactNode }) {
  return (
    <section className="bg-surf border border-red-500/30 rounded-[14px] overflow-hidden max-w-[560px] animate-up">
      <div className="p-[13px_17px] border-b border-red-500/20">
        <div className="text-[0.84rem] font-[600] tracking-[-0.02em] text-red-500">Danger zone</div>
        <div className="text-[0.68rem] text-tx2 mt-[1px]">{hint}</div>
      </div>
      <div className="divide-y divide-brd">{children}</div>
    </section>
  );
}
