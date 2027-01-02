import type { ReactNode } from "react";
import { Heading } from "@/components/ui/Heading";
import { Text } from "@/components/ui/Text";

/** The heading block at the top of a marketing page below the homepage. */
export function PageIntro({ eyebrow, title, children }: { eyebrow: string; title: ReactNode; children: ReactNode }) {
  return (
    <section className="relative overflow-hidden px-6 md:px-[52px] pt-32 md:pt-[150px] pb-12 md:pb-[64px] text-center">
      <div className="absolute rounded-full blur-[120px] pointer-events-none w-[420px] h-[320px] bg-acc-bg top-[-80px] left-1/2 -translate-x-1/2" />
      <div className="relative z-10 flex flex-col items-center animate-up">
        <Text variant="eyebrow">{eyebrow}</Text>
        <Heading variant="section" as="h1" className="max-w-[720px]">{title}</Heading>
        <Text variant="section" className="max-w-[560px] mx-auto">{children}</Text>
      </div>
    </section>
  );
}
