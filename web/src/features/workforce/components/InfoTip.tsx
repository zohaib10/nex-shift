import { Info } from "lucide-react";

/** A small (i) that explains a figure on hover or keyboard focus, and to screen readers. */
export function InfoTip({ text }: { text: string }) {
  return (
    <span className="relative inline-flex group/tip align-middle">
      <button
        type="button"
        aria-label={text}
        className="inline-flex w-[16px] h-[16px] items-center justify-center rounded-full text-tx3 hover:text-tx2 focus:outline-none focus-visible:ring-2 focus-visible:ring-acc-brd cursor-help bg-transparent border-0 p-0"
      >
        <Info className="w-[13px] h-[13px]" strokeWidth={2} />
      </button>
      <span
        role="tooltip"
        className="pointer-events-none absolute left-1/2 top-[20px] z-30 w-[240px] -translate-x-1/2 rounded-[8px] border border-brd2 bg-surf2 p-[9px_10px] text-[0.72rem] font-normal normal-case tracking-normal leading-[1.5] text-tx2 shadow-lg opacity-0 transition-opacity group-hover/tip:opacity-100 group-focus-within/tip:opacity-100"
      >
        {text}
      </span>
    </span>
  );
}
