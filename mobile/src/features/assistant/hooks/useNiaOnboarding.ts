import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { AxiosError } from "axios";
import api from "@/lib/api";
import type { NiaOnboarding } from "@/lib/preferences";
import { AI_KEY } from "./useAssistantQueries";

// Same as web/src/features/assistant/hooks/useNiaOnboarding.ts.

/** The welcome screen's answer, saved on the person so it shows once on every device. null brings it back. */
export function useSetNiaOnboarding() {
  const qc = useQueryClient();
  return useMutation<unknown, AxiosError, NiaOnboarding | null>({
    mutationFn: async (niaOnboarding) => (await api.patch("/auth/me/preferences", { niaOnboarding })).data,
    onSuccess: () =>
      Promise.all([qc.invalidateQueries({ queryKey: [AI_KEY, "tips"] }), qc.invalidateQueries({ queryKey: ["me"] })]),
  });
}
