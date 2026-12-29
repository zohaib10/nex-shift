import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { AxiosError } from "axios";
import api from "@/lib/api";
import type { NiaOnboarding } from "@/lib/preferences";
import { AI_KEY } from "./useAssistantQueries";

/**
 * The welcome screen's answer (manage a team, join one, explore), saved on
 * the person (PATCH /auth/me/preferences) so the welcome shows once, on
 * every device. null brings the welcome back.
 */
export function useSetNiaOnboarding() {
  const qc = useQueryClient();
  return useMutation<unknown, AxiosError, NiaOnboarding | null>({
    mutationFn: async (niaOnboarding) => (await api.patch("/auth/me/preferences", { niaOnboarding })).data,
    onSuccess: () =>
      Promise.all([qc.invalidateQueries({ queryKey: [AI_KEY, "tips"] }), qc.invalidateQueries({ queryKey: ["me"] })]),
  });
}
