import type { ReactNode } from "react";

/** A titled card holding a chart or table. */
export function ChartCard({
  title,
  subtitle,
  actions,
  className = "",
  children,
}: {
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={`bg-surf border border-brd rounded-[12px] p-[16px] md:p-[18px] min-w-0 ${className}`} aria-label={title}>
      <div className="flex items-start justify-between gap-3 mb-[14px]">
        <div className="min-w-0">
          <h3 className="text-[0.88rem] font-[600] text-tx tracking-[-0.01em]">{title}</h3>
          {subtitle && <p className="text-[0.74rem] text-tx3 mt-[2px]">{subtitle}</p>}
        </div>
        {actions && <div className="shrink-0 flex items-center gap-2">{actions}</div>}
      </div>
      {children}
    </section>
  );
}
