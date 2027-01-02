import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Heading } from "@/components/ui/Heading";
import { Text } from "@/components/ui/Text";
import { STEPS } from "../utils/content";
import { WeeklySchedulePreview } from "./WeeklySchedulePreview";

export function HowItWorksSection() {
  return (
    <div className="rev bg-bg2 border-y border-brd transition-all duration-300">
      <div className="max-w-[1160px] mx-auto py-16 md:py-[88px] px-6 md:px-[52px]">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 md:gap-[72px] items-center">
          <div>
            <Text variant="eyebrow">How it works</Text>
            <Heading variant="section">Up and running<br />in minutes.</Heading>
            <Text variant="section">From sign-up to a schedule your whole team can see, and what it tells you.</Text>
            <div className="flex flex-col mt-8 md:mt-[36px]">
              {STEPS.map((step, i) => (
                <div key={step.t} className="flex gap-4 md:gap-[18px] py-5 md:py-[22px] border-b border-brd last:border-none transition-colors duration-300">
                  <div className="font-geist text-[0.68rem] font-bold text-tx3 w-[22px] shrink-0 pt-[3px] tracking-[0.05em] transition-colors duration-300">{String(i + 1).padStart(2, "0")}</div>
                  <div>
                    <Heading variant="card" as="h4">{step.t}</Heading>
                    <Text variant="default">{step.d}</Text>
                  </div>
                </div>
              ))}
            </div>
            <Link href="/how-it-works" className="mt-4 inline-flex items-center gap-[6px] text-[0.86rem] font-medium text-acc hover:underline">
              The full walkthrough <ArrowRight className="w-[15px] h-[15px]" />
            </Link>
          </div>
          <WeeklySchedulePreview />
        </div>
      </div>
    </div>
  );
}
