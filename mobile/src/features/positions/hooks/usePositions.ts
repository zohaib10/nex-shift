// Copied from web/src/features/positions/hooks/usePositions.ts — keep the two in step.
import { useQuery } from "@tanstack/react-query";
import type { AxiosError } from "axios";
import api from "@/lib/api";

export interface Position {
  id: string;
  name: string;
  color: string;
}

type ApiError = AxiosError<{ message: string | string[] }>;

export function usePositions(orgId: string | null) {
  return useQuery<Position[], ApiError>({
    queryKey: ["positions", orgId],
    queryFn: async () => (await api.get(`/organizations/${orgId}/positions`)).data,
    enabled: !!orgId,
  });
}

