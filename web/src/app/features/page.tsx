import type { Metadata } from "next";
import { FeaturesPage } from "@/features/landing/components/FeaturesPage";

export const metadata: Metadata = {
  title: "Features — NexShift",
  description: "Scheduling, time off and swaps, availability, locations, team access, notifications and Nia, the NexShift assistant.",
};

export default function Features() {
  return <FeaturesPage />;
}
