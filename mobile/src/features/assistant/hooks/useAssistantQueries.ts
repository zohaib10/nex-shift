// Copied from web/src/features/assistant/hooks/useAssistantQueries.ts — keep them in step.
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import type { AxiosError } from "axios";
import api from "@/lib/api";
import type {
  AssistantAction,
  AssistantMessage,
  AssistantScope,
  AssistantTips,
  ConversationSummary,
} from "../types";

/** Every assistant query starts with "ai", so sign-out and scope changes can drop them together. */
export const AI_KEY = "ai";

/** Whether the backend has the assistant turned on (AI_ENABLED). */
export function useAssistantStatus() {
  return useQuery<{ enabled: boolean }, AxiosError>({
    queryKey: [AI_KEY, "status"],
    queryFn: async () => (await api.get("/ai/status")).data,
    staleTime: 10 * 60_000,
    retry: false,
  });
}

/** The person's conversations in exactly this scope (organization and location), newest first. */
export function useConversations(scope: AssistantScope, enabled: boolean) {
  return useQuery<{ conversations: ConversationSummary[]; nextCursor: string | null }, AxiosError>({
    queryKey: [AI_KEY, "conversations", scope.orgId ?? null, scope.locationId ?? null],
    queryFn: async () => (await api.get("/ai/conversations", { params: { ...scope, limit: 30 } })).data,
    enabled,
  });
}

/** The latest messages of a conversation, oldest first; ones the person can no longer see come back hidden. */
export function useConversationMessages(conversationId: string | null) {
  return useQuery<AssistantMessage[], AxiosError>({
    queryKey: [AI_KEY, "messages", conversationId],
    queryFn: async () => {
      const page = (await api.get(`/ai/conversations/${conversationId}/messages`, { params: { limit: 50 } })).data as {
        messages: AssistantMessage[];
      };
      return [...page.messages].reverse();
    },
    enabled: !!conversationId,
  });
}

export function useDeleteConversation() {
  const qc = useQueryClient();
  return useMutation<unknown, AxiosError, string>({
    mutationFn: async (id) => (await api.delete(`/ai/conversations/${id}`)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: [AI_KEY, "conversations"] }),
  });
}

/** The setup guide and suggestions for this scope: rules over the data, no AI call. */
export function useAssistantTips(scope: AssistantScope, enabled: boolean) {
  return useQuery<AssistantTips, AxiosError>({
    queryKey: [AI_KEY, "tips", scope.orgId ?? null, scope.locationId ?? null],
    queryFn: async () => (await api.get("/ai/tips", { params: scope })).data,
    enabled,
    staleTime: 2 * 60_000,
  });
}

/** After a confirmed change: every non-assistant query may be stale (schedule, team, requests…). */
export function refreshAppData(qc: QueryClient) {
  return qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== AI_KEY });
}

/** Confirm or cancel a proposed change. The backend runs it at most once, whoever asks. */
export function useActionDecision(conversationId: string | null) {
  const qc = useQueryClient();
  return useMutation<
    {
      action: AssistantAction;
      message: { id: string; content: string } | null;
      /** A follow-up the server offered right away (publish the new drafts), pending. */
      next?: AssistantAction;
    },
    AxiosError,
    { id: string; decision: "confirm" | "cancel" }
  >({
    mutationFn: async ({ id, decision }) => (await api.post(`/ai/actions/${id}/${decision}`)).data,
    onSettled: async (data) => {
      await qc.invalidateQueries({ queryKey: [AI_KEY, "messages", conversationId] });
      await qc.invalidateQueries({ queryKey: [AI_KEY, "tips"] });
      if (data?.action.status === "succeeded") await refreshAppData(qc);
    },
  });
}
