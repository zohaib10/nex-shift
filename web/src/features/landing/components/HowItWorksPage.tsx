import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Heading } from "@/components/ui/Heading";
import { Text } from "@/components/ui/Text";
import { STEPS } from "../utils/content";
import { MarketingPage } from "./MarketingPage";
import { PageIntro } from "./PageIntro";
import { RolesSection } from "./RolesSection";
import { CoveragePreview } from "./CoveragePreview";

/** /how-it-works: from sign-up to a running week, then who can do what. */
export function HowItWorksPage() {
  return (
    <MarketingPage>
      <PageIntro eyebrow="How it works" title={<>From sign-up to a<br />published schedule.</>}>
        Set up your organization, bring in your team, build the week and publish it, then see how it went. Here&apos;s what happens at each step.
      </PageIntro>
      <div className="max-w-[1160px] mx-auto px-6 md:px-[52px] pb-12 md:pb-[72px] grid grid-cols-1 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] gap-10 lg:gap-[64px] items-start">
        <ol className="list-none flex flex-col">
          {STEPS.map((s, i) => (
            <li key={s.t} className="rev flex gap-4 md:gap-[22px] py-7 md:py-[30px] border-b border-brd last:border-none">
              <div className="font-geist text-[0.75rem] font-bold text-acc w-[26px] shrink-0 pt-[6px] tracking-[0.05em]">{String(i + 1).padStart(2, "0")}</div>
              <div>
                <Heading variant="section" as="h2" className="!text-[clamp(1.25rem,2vw,1.5rem)]">{s.t}</Heading>
                <Text variant="section" className="!max-w-none">{s.d}</Text>
                <ul className="mt-[12px] flex flex-col gap-[8px] list-disc pl-[18px] marker:text-tx3">
                  {s.more.map((m) => <li key={m} className="text-[0.86rem] text-tx2 font-light leading-[1.65]">{m}</li>)}
                </ul>
              </div>
            </li>
          ))}
        </ol>
        <div className="rev lg:sticky lg:top-[110px]">
          <CoveragePreview />
          <Link href="/features" className="mt-5 inline-flex items-center gap-[6px] text-[0.86rem] font-medium text-acc hover:underline">
            See every feature <ArrowRight className="w-[15px] h-[15px]" />
          </Link>
        </div>
      </div>
      <div className="border-t border-brd">
        <RolesSection />
      </div>
    </MarketingPage>
  );
}
