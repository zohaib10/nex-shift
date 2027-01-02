"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Heading } from "@/components/ui/Heading";
import { Text } from "@/components/ui/Text";

export function CtaSection() {
  const router = useRouter();
  return (
    <div className="rev py-16 md:py-[96px] px-6 md:px-[52px] text-center relative overflow-hidden bg-bg border-t border-brd transition-colors duration-300">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_50%_80%_at_50%_100%,var(--color-acc-bg),transparent)] pointer-events-none" />
      <Heading variant="cta" className="relative z-10">Your team deserves<br />a better schedule.</Heading>
      <Text variant="cta" className="relative z-10">Set up your organization and first location in a few minutes, then invite your team.</Text>
      <div className="relative z-10 flex flex-col sm:flex-row gap-4 sm:gap-[14px] items-center justify-center">
        <Button size="lg" className="w-full sm:w-auto" onClick={() => router.push("/signup")}>Get started <ArrowRight className="w-[17px] h-[17px] ml-[2px]" /></Button>
        <Link href="/login" className="text-[0.9rem] font-medium text-tx2 hover:text-tx transition-colors duration-200 px-3 py-2">I already have an account</Link>
      </div>
      <p className="text-[0.73rem] text-tx3 mt-5 transition-colors duration-300 relative z-10">No credit card required</p>
    </div>
  );
}
