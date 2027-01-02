"use client";

import type { ReactNode } from "react";
import { PublicHeader } from "@/components/PublicHeader";
import { useRevealOnScroll } from "../hooks/useRevealOnScroll";
import { CtaSection } from "./CtaSection";
import { LandingFooter } from "./LandingFooter";

/** The frame of a public page below the homepage: header, content, sign-up call and footer. */
export function MarketingPage({ children }: { children: ReactNode }) {
  useRevealOnScroll(true);
  return (
    <main>
      <PublicHeader variant="marketing" />
      {children}
      <CtaSection />
      <LandingFooter />
    </main>
  );
}
