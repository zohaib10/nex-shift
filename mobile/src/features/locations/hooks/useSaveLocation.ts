import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { AxiosError } from "axios";
import api from "@/lib/api";
import type { OrgLocation } from "@/context/OrgContext";
import { locationBody, type LocationValues } from "../utils/locationForm";

/**
 * Add a location (no `locationId`) or change one's name and address; the
 * backend works out the time zone again. Same requests as web's
 * LocationPanel. Refreshes the org list, which carries the locations.
 */
export function useSaveLocation(orgId: string | null) {
  const qc = useQueryClient();
  return useMutation<Omit<OrgLocation, "role">, AxiosError<{ message: string | string[] }>, { locationId?: string; values: LocationValues }>({
    mutationFn: async ({ locationId, values }) =>
      (locationId
        ? await api.patch(`/organizations/${orgId}/locations/${locationId}`, locationBody(values))
        : await api.post(`/organizations/${orgId}/locations`, locationBody(values))
      ).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["orgs"] }),
  });
}
