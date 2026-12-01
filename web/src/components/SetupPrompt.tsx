import type * as React from "react";
import Link from "next/link";
import { ArrowRight, X } from "lucide-react";

const actionClass =
  "h-[32px] px-[13px] rounded-[8px] bg-acc text-[#07090E] text-[0.78rem] font-[600] flex items-center gap-[5px] hover:opacity-85 transition-opacity no-underline shrink-0 border-none cursor-pointer";

/**
 * A dashboard nudge to finish setting something up (availability, opening
 * hours, positions). Callers decide when it shows; it goes once the thing is done.
 */
export function SetupPrompt({
  icon: Icon,
  title,
  children,
  action,
  onDismiss,
  dismissLabel = "Hide this reminder",
}: {
  icon: React.ElementType;
  title: string;
  /** One or two sentences: what's missing and what it costs them. */
  children: React.ReactNode;
  action: { label: string; href: string } | { label: string; onClick: () => void };
  /** Omit to make it undismissable. */
  onDismiss?: () => void;
  dismissLabel?: string;
}) {
  const label = (
    <>
      {action.label} <ArrowRight className="w-[13px] h-[13px]" strokeWidth={2.5} />
    </>
  );

  return (
    <div className="flex flex-wrap items-center gap-[12px] p-[13px_16px] mb-[14px] rounded-[12px] border border-acc-brd bg-acc-bg animate-up">
      <div className="w-[34px] h-[34px] rounded-[9px] bg-surf border border-acc-brd flex items-center justify-center shrink-0">
        <Icon className="w-[16px] h-[16px] text-acc" strokeWidth={2} />
      </div>
      <div className="flex-1 min-w-[220px]">
        <div className="text-[0.84rem] font-[600] tracking-[-0.02em] text-tx">{title}</div>
        <div className="text-[0.74rem] text-tx2 mt-[1px] leading-[1.5]">{children}</div>
      </div>
      {"href" in action ? (
        <Link href={action.href} className={actionClass}>{label}</Link>
      ) : (
        <button type="button" onClick={action.onClick} className={actionClass}>{label}</button>
      )}
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label={dismissLabel}
          className="w-[24px] h-[24px] flex items-center justify-center rounded-[6px] text-tx3 bg-transparent border-none cursor-pointer hover:text-tx shrink-0"
        >
          <X className="w-[13px] h-[13px]" strokeWidth={2} />
        </button>
      )}
    </div>
  );
}
