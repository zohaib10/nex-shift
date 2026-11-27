"use client";

import { Loader2 } from "lucide-react";
import { apiErrorMessage } from "@/features/team/hooks/useTeam";
import { useMyAvailability } from "../hooks/useAvailability";
import { WeeklyHoursForm } from "./WeeklyHoursForm";
import { UnavailableDates } from "./UnavailableDates";

/** Your own availability: weekly hours and days off. Managers see it when scheduling. */
export function AvailabilityEditor() {
  const { data, isLoading, error } = useMyAvailability();

  if (isLoading) return <div className="flex justify-center py-[40px]"><Loader2 className="w-[18px] h-[18px] animate-spin text-acc" /></div>;
  if (error || !data) return <p className="text-[0.8rem] text-red-500">{apiErrorMessage(error, "Couldn't load your availability.")}</p>;

  return (
    <div className="space-y-[14px] animate-up">
      {/* Re-key on the saved hours so the form resets to them after a save. */}
      <WeeklyHoursForm key={`${data.isSet}:${JSON.stringify(data.windows)}`} availability={data} />
      <UnavailableDates dates={data.unavailableDates} />
    </div>
  );
}
