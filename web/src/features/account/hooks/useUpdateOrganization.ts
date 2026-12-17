import { useMutation } from "@tanstack/react-query";
import type { AxiosError } from "axios";
import api from "@/lib/api";
import { useOrg, type UserOrg } from "@/context/OrgContext";

type Details = Pick<UserOrg, "name" | "type" | "typeOther" | "phone" | "website">;
type ApiError = AxiosError<{ message?: string | string[] }>;

/** Owners and admins: save the organization's details (PATCH /organizations/:orgId), then show them everywhere. */
export function useUpdateOrganization(orgId: string) {
  const { updateOrgDetails } = useOrg();
  return useMutation<Details & { id: string }, ApiError, { name: string; type: string; typeOther: string; phone: string; website: string }>({
    mutationFn: async (body) => (await api.patch(`/organizations/${orgId}`, body)).data,
    onSuccess: ({ name, type, typeOther, phone, website }) => updateOrgDetails(orgId, { name, type, typeOther, phone, website }),
  });
}
