import type { Metadata } from "next";
import { HowItWorksPage } from "@/features/landing/components/HowItWorksPage";

export const metadata: Metadata = {
  title: "How it works — NexShift",
  description: "Set up your organization, invite your team, build the schedule and publish it. What happens at each step.",
};

export default function HowItWorks() {
  return <HowItWorksPage />;
}
