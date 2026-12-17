import type * as React from "react";

/** A Settings card: title, subtitle, then its content. Same look as Account and Dashboard cards. */
export function SettingsSection({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <section className="bg-surf border border-brd rounded-[14px] overflow-hidden max-w-[560px] animate-up">
      <div className="p-[13px_17px] border-b border-brd">
        <div className="text-[0.84rem] font-[600] tracking-[-0.02em] text-tx">{title}</div>
        {subtitle && <div className="text-[0.68rem] text-tx2 mt-[1px]">{subtitle}</div>}
      </div>
      <div className="p-[17px]">{children}</div>
    </section>
  );
}
