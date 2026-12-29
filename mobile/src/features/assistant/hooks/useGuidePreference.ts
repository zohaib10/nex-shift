import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AxiosError } from "axios";
import api from "@/lib/api";

interface Me {
  id: string;
  /** Mirrors backend/src/auth/preferences.ts DASHBOARD_CARDS; the assistant uses "assistantGuide". */
  hiddenDashboardCards: string[];
}

const GUIDE = "assistantGuide";

/**
 * Whether the person hid the assistant's setup guide and suggestions: the
 * web's "assistantGuide" dashboard card, saved on the person so hiding it on
 * the phone hides it on the web too. Same optimistic update as the push
 * category settings.
 */
export function useGuidePreference() {
  const qc = useQueryClient();
  const { data } = useQuery<Me, AxiosError>({
    queryKey: ["me"],
    queryFn: async () => (await api.get("/auth/me")).data,
    staleTime: 5 * 60_000,
  });
  const hiddenCards = data?.hiddenDashboardCards ?? [];
  const save = useMutation<Me, AxiosError, string[], { previous?: Me }>({
    mutationFn: async (hiddenDashboardCards) => (await api.patch("/auth/me/preferences", { hiddenDashboardCards })).data,
    onMutate: async (next) => {
      await qc.cancelQueries({ queryKey: ["me"] });
      const previous = qc.getQueryData<Me>(["me"]);
      if (previous) qc.setQueryData<Me>(["me"], { ...previous, hiddenDashboardCards: next });
      return { previous };
    },
    onError: (_e, _next, ctx) => {
      if (ctx?.previous) qc.setQueryData(["me"], ctx.previous);
    },
  });
  return {
    hidden: hiddenCards.includes(GUIDE),
    setHidden: (hide: boolean) =>
      save.mutate(hide ? [...new Set([...hiddenCards, GUIDE])] : hiddenCards.filter((c) => c !== GUIDE)),
  };
}
