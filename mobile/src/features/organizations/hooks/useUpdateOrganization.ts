// Mirrors web/src/features/account/hooks/useUpdateOrganization.ts; the app refreshes its org list instead.
import { useMutation, useQueryClient } from "@tanstack/react-query";
import api, { type ApiError } from "@/lib/api";

export interface OrganizationDetails {
  name: string;
  type: string;
  typeOther: string;
  phone: string;
  website: string;
}

/** Owners and admins: save the organization's details (PATCH /organizations/:orgId), then reload the org list. */
export function useUpdateOrganization(orgId: string) {
  const qc = useQueryClient();
  return useMutation<unknown, ApiError, OrganizationDetails>({
    mutationFn: async (body) => (await api.patch(`/organizations/${orgId}`, body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["orgs"] }),
  });
}
