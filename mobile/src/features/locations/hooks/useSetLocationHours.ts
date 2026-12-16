// Copied from web/src/features/locations/hooks/useSetLocationHours.ts — keep the two in step.
import { useMutation } from "@tanstack/react-query";
import type { AxiosError } from "axios";
import api from "@/lib/api";
import type { OrgLocation } from "@/context/OrgContext";
import type { WeeklyWindow } from "@/lib/weekly-hours/draft";

/** Replace a location's weekly opening hours. Returns the location, hours included. */
export function useSetLocationHours(orgId: string | null) {
  return useMutation<Omit<OrgLocation, "role">, AxiosError<{ message: string | string[] }>, { locationId: string; windows: WeeklyWindow[] }>({
    mutationFn: async ({ locationId, windows }) =>
      (await api.put(`/organizations/${orgId}/locations/${locationId}/hours`, { windows })).data,
  });
}
