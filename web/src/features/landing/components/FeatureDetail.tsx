import { Check } from "lucide-react";
import { Heading } from "@/components/ui/Heading";
import { Text } from "@/components/ui/Text";
import type { FeatureGroup } from "../utils/content";

/** One feature area on the Features page: what it is, then what it does. */
export function FeatureDetail({ group }: { group: FeatureGroup }) {
  const Icon = group.icon;
  return (
    <section id={group.id} className="rev scroll-mt-[96px] grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] gap-6 md:gap-[48px] py-10 md:py-[52px] border-b border-brd last:border-none">
      <div>
        <div className="w-[38px] h-[38px] rounded-[9px] bg-acc-bg flex items-center justify-center mb-[16px]">
          <Icon className="w-[18px] h-[18px] text-acc" />
        </div>
        <Heading variant="section" as="h2" className="!text-[clamp(1.4rem,2.4vw,1.8rem)]">{group.title}</Heading>
        <Text variant="section">{group.summary}</Text>
      </div>
      <ul className="flex flex-col gap-[12px] list-none md:pt-[54px]">
        {group.points.map((p) => (
          <li key={p} className="flex items-start gap-[10px] text-[0.9rem] text-tx2 leading-[1.6]">
            <span className="mt-[3px] w-[18px] h-[18px] rounded-[5px] shrink-0 flex items-center justify-center bg-acc-bg text-acc border border-acc-brd">
              <Check className="w-[11px] h-[11px]" strokeWidth={3} />
            </span>
            {p}
          </li>
        ))}
      </ul>
    </section>
  );
}
