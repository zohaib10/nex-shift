"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Heading } from "@/components/ui/Heading";
import { Text } from "@/components/ui/Text";

export function HeroSection() {
  const router = useRouter();
  return (
    <section className="min-h-[100svh] flex flex-col items-center justify-center px-6 md:px-[52px] pt-28 md:pt-[100px] pb-16 md:pb-[64px] text-center relative overflow-hidden">
      <div className="absolute rounded-full blur-[120px] pointer-events-none w-[400px] h-[400px] md:w-[660px] md:h-[500px] bg-acc-bg top-[-60px] left-[-160px] animate-[var(--animate-od1)]" />
      <div className="absolute rounded-full blur-[120px] pointer-events-none w-[350px] h-[350px] md:w-[520px] md:h-[520px] bg-blu-bg bottom-[-40px] right-[-100px] animate-[var(--animate-od2)]" />

      <div className="inline-flex items-center gap-[7px] bg-acc-bg border border-acc-brd text-acc py-[5px] px-[14px] rounded-full text-[0.7rem] font-semibold tracking-[0.07em] uppercase mb-6 md:mb-[26px] animate-up relative z-10">
        <span className="w-[5px] h-[5px] rounded-full bg-acc animate-[var(--animate-blink)]" />
        Healthcare staff scheduling
      </div>

      <Heading variant="hero" as="h1" className="relative z-10">
        Staff smarter.<br /><span className="grad">Schedule faster.</span>
      </Heading>

      <Text variant="hero" className="relative z-10">
        Schedules, time off, shift swaps and availability for your whole team, on the web and on their phones. From a single clinic to many locations.
      </Text>

      <div className="mt-8 md:mt-[34px] flex flex-col sm:flex-row gap-4 sm:gap-[11px] items-center justify-center animate-up [animation-delay:210ms] relative z-10">
        <Button size="lg" className="w-full sm:w-auto" onClick={() => router.push("/signup")}>Get started <ArrowRight className="w-[17px] h-[17px] ml-[2px]" /></Button>
        <Link href="/how-it-works" className="text-[0.9rem] font-medium text-tx2 hover:text-tx transition-colors duration-200 px-3 py-2">
          See how it works
        </Link>
      </div>
    </section>
  );
}
