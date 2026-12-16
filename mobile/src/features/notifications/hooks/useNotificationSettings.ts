import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AxiosError } from "axios";
import api from "@/lib/api";
import type { PushCategory } from "@/lib/preferences";

interface Me {
  id: string;
  mutedPushCategories: PushCategory[];
}

/**
 * Which push categories are muted, saved on the person (PATCH
 * /auth/me/preferences) so it follows them to every phone. Updates at once and
 * rolls back if saving fails, like the web's dashboard cards.
 */
export function useMutedPushCategories() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery<Me, AxiosError>({
    queryKey: ["me"],
    queryFn: async () => (await api.get("/auth/me")).data,
    staleTime: 5 * 60_000,
  });
  const muted = data?.mutedPushCategories ?? [];

  const save = useMutation<Me, AxiosError, PushCategory[], { previous?: Me }>({
    mutationFn: async (mutedPushCategories) => (await api.patch("/auth/me/preferences", { mutedPushCategories })).data,
    onMutate: async (next) => {
      await qc.cancelQueries({ queryKey: ["me"] });
      const previous = qc.getQueryData<Me>(["me"]);
      if (previous) qc.setQueryData<Me>(["me"], { ...previous, mutedPushCategories: next });
      return { previous };
    },
    onError: (_e, _next, ctx) => {
      if (ctx?.previous) qc.setQueryData(["me"], ctx.previous);
    },
  });

  return {
    ready: !isLoading && !!data,
    isMuted: (c: PushCategory) => muted.includes(c),
    setMuted: (c: PushCategory, mute: boolean) => save.mutate(mute ? [...new Set([...muted, c])] : muted.filter((x) => x !== c)),
    error: save.error,
  };
}
