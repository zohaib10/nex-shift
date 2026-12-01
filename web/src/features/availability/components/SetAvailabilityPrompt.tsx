import { CalendarClock } from "lucide-react";
import { SetupPrompt } from "@/components/SetupPrompt";
import { useNeedsAvailability } from "../hooks/useAvailability";

/**
 * Dashboard nudge for someone who has never set availability. Until they do,
 * they count as available any time, so managers get no warning when they
 * schedule them for hours they can't work. Disappears once they save.
 */
export function SetAvailabilityPrompt({ onDismiss }: { /** Omit to make it undismissable (staff). */ onDismiss?: () => void }) {
  if (!useNeedsAvailability()) return null;

  return (
    <SetupPrompt
      icon={CalendarClock}
      title="Set your availability"
      action={{ label: "Set availability", href: "/dashboard/availability" }}
      onDismiss={onDismiss}
      dismissLabel="Hide availability reminder"
    >
      Until you do, managers see you as available any time, so you could be scheduled for hours you can&apos;t work.
    </SetupPrompt>
  );
}
