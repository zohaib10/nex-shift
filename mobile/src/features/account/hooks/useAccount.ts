// Copied from web/src/features/account/hooks/useAccount.ts — keep the two in step.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AxiosError } from "axios";
import api from "@/lib/api";

type ApiError = AxiosError<{ message?: string | string[]; code?: string; organizations?: { id: string; name: string }[] }>;

export interface DeletionPreview {
  /** Sign-in methods linked to the account: email, google, apple. */
  providers: string[];
  /** True if they last signed in more than `recentAuthMinutes` ago. */
  reauthRequired: boolean;
  recentAuthMinutes: number;
  /** Organizations they belong to. */
  memberships: number;
  /** Organizations they own: each must be transferred or deleted first. */
  ownedOrganizations: { id: string; name: string; eligibleNewOwners: { userId: string; name: string }[] }[];
  apple: { linked: boolean; reauthRequired: boolean };
}

/** What deleting the account involves (GET /auth/me/deletion). Always fresh. */
export function useDeletionPreview(enabled: boolean) {
  return useQuery<DeletionPreview, ApiError>({
    queryKey: ["account-deletion"],
    queryFn: async () => (await api.get("/auth/me/deletion")).data,
    enabled,
    staleTime: 0,
  });
}

/** Deletes the signed-in account. 'pending' means it's done for them; a background step finishes. */
export function useDeleteAccount() {
  return useMutation<{ status: "completed" | "pending"; reference: string }, ApiError, void>({
    mutationFn: async () => (await api.delete("/auth/me", { data: { confirm: "DELETE" } })).data,
  });
}

/** Hand the org to an admin. Refreshes the org list (your role changes), its team, and deletion eligibility. */
export function useTransferOwnership(orgId: string) {
  const qc = useQueryClient();
  return useMutation<{ success: boolean }, ApiError, { userId: string }>({
    mutationFn: async (body) => (await api.post(`/organizations/${orgId}/transfer-ownership`, body)).data,
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["account-deletion"] }),
        qc.invalidateQueries({ queryKey: ["orgs"] }),
        qc.invalidateQueries({ queryKey: ["team", orgId] }),
      ]);
    },
  });
}

/** Delete the org. Drops everything cached for it, then refreshes the org list and deletion eligibility. */
export function useDeleteOrganization(orgId: string) {
  const qc = useQueryClient();
  return useMutation<{ success: boolean }, ApiError, { confirmName: string }>({
    mutationFn: async (body) => (await api.delete(`/organizations/${orgId}`, { data: body })).data,
    onSuccess: async () => {
      qc.removeQueries({ predicate: (q) => q.queryKey.includes(orgId) });
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["account-deletion"] }),
        qc.invalidateQueries({ queryKey: ["orgs"] }),
      ]);
    },
  });
}

/** The machine-readable code on an error response, e.g. REAUTH_REQUIRED, OWNS_ORGANIZATIONS. */
export function apiErrorCode(err: ApiError | null): string | undefined {
  return err?.response?.data?.code;
}

export function accountErrorMessage(err: ApiError | null, fallback: string): string {
  if (!err) return fallback;
  if (!err.response) return "Couldn't reach NexShift. Check your connection and try again.";
  const msg = err.response.data?.message;
  return (Array.isArray(msg) ? msg[0] : msg) || fallback;
}
