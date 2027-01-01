// Copied from web/src/features/assistant/hooks/useAssistantChat.ts — keep them in step.
import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AI_KEY, refreshAppData } from "./useAssistantQueries";
import { errorMessage, streamChat } from "../utils/stream";
import type { AssistantAction, AssistantScope, ChatPhase } from "../types";

/**
 * One conversation's chat: sends a message over the streaming endpoint and
 * tracks what the person is waiting on (connecting, thinking, looking things
 * up, preparing a change, writing the answer). The saved conversation is
 * the source of truth: once an answer is done, the messages are refetched
 * and the streamed draft is dropped.
 */
export function useAssistantChat(
  scope: AssistantScope,
  onAnswer?: (text: string, action?: AssistantAction) => void,
  /** The screen they're on, a hint for the backend (never access). */
  screen?: string,
) {
  const qc = useQueryClient();
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [phase, setPhase] = useState<ChatPhase>("idle");
  const [draft, setDraft] = useState("");
  const [pendingUser, setPendingUser] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  // `busy` is render state, so two sends in the same tick (a voice result
  // delivered twice, a double tap) would both see it false: this can't.
  const sending = useRef(false);

  // A new organization or location starts a new conversation: never reuse one across scopes.
  const key = `${scope.orgId ?? ""}:${scope.locationId ?? ""}`;
  const [scopeKey, setScopeKey] = useState(key);
  if (scopeKey !== key) {
    setScopeKey(key);
    setConversationId(null);
    setPhase("idle");
    setDraft("");
    setPendingUser(null);
    setError(null);
  }
  const currentKey = useRef(key);
  useEffect(() => {
    currentKey.current = key;
    abort.current?.abort();
  }, [key]);

  const busy = phase !== "idle" && phase !== "failed";

  const send = useCallback(
    async (text: string, opts: { voice?: boolean } = {}): Promise<boolean> => {
      const message = text.trim();
      if (!message || busy || sending.current) return false;
      sending.current = true;
      setPendingUser(message);
      setError(null);
      setDraft("");
      setPhase("connecting");
      const controller = new AbortController();
      abort.current = controller;
      const sentFor = key;
      const stale = () => currentKey.current !== sentFor;
      let doneWith: { conversationId: string; message: string; action?: AssistantAction } | null = null;
      try {
        await streamChat(
          {
            message,
            ...(conversationId ? { conversationId } : scope),
            ...(screen ? { screen } : {}),
            ...(opts.voice ? { voice: true } : {}),
          },
          (e) => {
            if (e.type === "status") {
              setPhase(e.state);
              // A tool call after some text: that text was a preamble, not the answer.
              if (e.state !== "responding") setDraft("");
            } else if (e.type === "delta") {
              setDraft((d) => d + e.text);
            } else if (e.type === "done") {
              doneWith = e;
            } else if (e.type === "error") {
              throw new Error(e.message);
            }
          },
          controller.signal,
        );
        const done = doneWith as { conversationId: string; message: string; action?: AssistantAction } | null;
        if (stale()) return false;
        if (!done) throw new Error("The answer was cut off. Please try again.");
        setConversationId(done.conversationId);
        await Promise.all([
          qc.invalidateQueries({ queryKey: [AI_KEY, "messages", done.conversationId] }),
          qc.invalidateQueries({ queryKey: [AI_KEY, "conversations"] }),
          qc.invalidateQueries({ queryKey: [AI_KEY, "tips"] }),
          done.action?.status === "succeeded" ? refreshAppData(qc) : Promise.resolve(),
        ]);
        setPendingUser(null);
        setDraft("");
        setPhase("idle");
        onAnswer?.(done.message, done.action);
        return true;
      } catch (e) {
        if (controller.signal.aborted || stale()) {
          setPhase("idle");
          setPendingUser(null);
          return false;
        }
        setError(e instanceof Error && !("response" in e) ? e.message : errorMessage(e));
        setDraft("");
        setPhase("failed");
        return false;
      } finally {
        abort.current = null;
        sending.current = false;
      }
    },
    [busy, conversationId, key, onAnswer, qc, scope, screen],
  );

  const retry = useCallback(() => {
    if (pendingUser) void send(pendingUser);
  }, [pendingUser, send]);

  /** Stop listening to the current answer (it's still saved), and start over or switch. */
  const open = useCallback((id: string | null) => {
    abort.current?.abort();
    setConversationId(id);
    setPhase("idle");
    setDraft("");
    setPendingUser(null);
    setError(null);
  }, []);

  return { conversationId, phase, busy, draft, pendingUser, error, send, retry, open };
}
