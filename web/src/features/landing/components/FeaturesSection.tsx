import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Heading } from "@/components/ui/Heading";
import { Text } from "@/components/ui/Text";
import { FEATURE_GROUPS } from "../utils/content";

/** The homepage's six headline features; the Features page has them all. */
const SHOWN = ["scheduling", "requests", "availability", "locations", "analytics", "nia"];

export function FeaturesSection() {
  const shown = FEATURE_GROUPS.filter((g) => SHOWN.includes(g.id));
  return (
    <div className="rev max-w-[1160px] mx-auto py-16 md:py-[88px] px-6 md:px-[52px]">
      <Text variant="eyebrow">Features</Text>
      <Heading variant="section">Everything your team needs.<br />Nothing they don&apos;t.</Heading>
      <Text variant="section">Built for clinical teams, from a single clinic to an organization with many locations.</Text>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-[1px] bg-brd border border-brd rounded-[15px] overflow-hidden mt-10 md:mt-[52px] transition-all duration-300">
        {shown.map(({ id, icon: Icon, title, summary }) => (
          <Link key={id} href={`/features#${id}`} className="group bg-surf p-6 md:p-[34px_30px] relative overflow-hidden transition-colors duration-[220ms] hover:bg-surf2">
            <div className="absolute top-0 left-0 right-0 h-[1.5px] bg-gradient-to-r from-acc to-blu scale-x-0 origin-left transition-transform duration-[330ms] ease-out group-hover:scale-x-100" />
            <div className="w-[38px] h-[38px] rounded-[9px] bg-acc-bg flex items-center justify-center text-[1rem] mb-[16px] transition-colors duration-300">
              <Icon className="w-[18px] h-[18px] text-acc" />
            </div>
            <Heading variant="card" as="h3">{title}</Heading>
            <Text variant="default">{summary}</Text>
          </Link>
        ))}
      </div>
      <Link href="/features" className="mt-6 inline-flex items-center gap-[6px] text-[0.86rem] font-medium text-acc hover:underline">
        See every feature <ArrowRight className="w-[15px] h-[15px]" />
      </Link>
    </div>
  );
}
