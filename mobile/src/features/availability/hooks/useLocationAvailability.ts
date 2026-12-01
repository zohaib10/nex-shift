// Copied from web/src/features/availability/hooks/useLocationAvailability.ts — keep the two in step.
import { useQuery } from "@tanstack/react-query";
import type { AxiosError } from "axios";
import api from "@/lib/api";
import type { Availability } from "./useAvailability";

export type MemberAvailability = Availability & { userId: string };

/** Everyone schedulable at a location, with unavailable dates in [from, to] ("YYYY-MM-DD"). Managers only. */
export function useLocationAvailability(orgId: string | null, locationId: string | null, from: string, to: string) {
  return useQuery<MemberAvailability[], AxiosError>({
    queryKey: ["availability", "location", orgId, locationId, from, to],
    queryFn: async () =>
      (await api.get(`/organizations/${orgId}/locations/${locationId}/availability`, { params: { from, to } })).data,
    enabled: !!orgId && !!locationId,
  });
}
