import { Sparkles } from "lucide-react";
import { NIA_ASSETS } from "@/features/assistant/utils/nia-assets.generated";
import { askNia } from "@/features/assistant/utils/ask";

/**
 * "Insights from Nia": short observations the backend works out from these
 * same figures with fixed rules (no AI call). "Ask Nia" opens the assistant
 * with a typed question about this period; nothing is read aloud.
 */
export function NiaInsights({ insights, question }: { insights: { key: string; text: string }[]; question: string }) {
  const art = NIA_ASSETS.idle;
  return (
    <section aria-label="Insights from Nia" className="bg-surf border border-brd rounded-[12px] p-[14px_16px] flex gap-[14px] items-start">
      <div className="w-[44px] h-[44px] rounded-[10px] bg-acc-bg flex items-center justify-center shrink-0 overflow-hidden">
        {/* eslint-disable @next/next/no-img-element -- small GIFs; next/image would re-encode them */}
        {art?.animated && <img src={art.animated} alt="" className="w-[40px] h-[40px] object-contain motion-reduce:hidden" />}
        {art?.still ? (
          <img src={art.still} alt="" className={`w-[40px] h-[40px] object-contain ${art.animated ? "hidden motion-reduce:block" : ""}`} />
        ) : (
          <Sparkles
            className={`w-[18px] h-[18px] text-acc ${art?.animated ? "hidden motion-reduce:block" : ""}`}
            aria-hidden="true"
          />
        )}
        {/* eslint-enable @next/next/no-img-element */}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-[0.82rem] font-[600] text-acc">Insights from Nia</h3>
          <button
            type="button"
            onClick={() => askNia(question)}
            className="text-[0.74rem] font-medium text-acc hover:underline bg-transparent border-0 p-0 cursor-pointer shrink-0"
          >
            Ask Nia
          </button>
        </div>
        <ul className="mt-[4px] flex flex-col gap-[4px]">
          {insights.map((i) => (
            <li key={i.key} className="text-[0.8rem] text-tx2 leading-[1.55]">{i.text}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}
