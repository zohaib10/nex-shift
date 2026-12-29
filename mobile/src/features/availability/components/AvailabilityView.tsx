import { useQueryClient } from "@tanstack/react-query";
import { apiErrorMessage } from "@/lib/api";
import { Screen } from "@/components/ui/Screen";
import { ErrorText, Loading } from "@/components/ui/States";
import { useMyAvailability } from "../hooks/useAvailability";
import { DaysOffCard } from "./DaysOffCard";
import { WeeklyHoursCard } from "./WeeklyHoursCard";

/** Your weekly hours and days off. Managers see them when scheduling. */
export function AvailabilityView() {
  const { data, isLoading, error } = useMyAvailability();
  const qc = useQueryClient();
  return (
    // The day-off note is near the bottom: scroll it above the keyboard.
    <Screen automaticallyAdjustKeyboardInsets keyboardDismissMode="interactive" onRefresh={() => qc.invalidateQueries({ queryKey: ["availability"] })}>
      {isLoading ? (
        <Loading />
      ) : error || !data ? (
        <ErrorText message={apiErrorMessage(error, "Couldn't load your availability.")} />
      ) : (
        <>
          {/* Re-key on the saved hours so the form resets to them after a save. */}
          <WeeklyHoursCard key={`${data.isSet}:${JSON.stringify(data.windows)}`} availability={data} />
          <DaysOffCard dates={data.unavailableDates} />
        </>
      )}
    </Screen>
  );
}
