import { useEffect, useRef, type ReactNode } from "react";
import { AssistantMessageBubble } from "./AssistantMessageBubble";
import { AssistantStatus } from "./AssistantStatus";
import { Markdown } from "./Markdown";
import type { AssistantMessage, ChatPhase } from "../types";

/** The messages, the answer being written, what's happening and any error. */
export function AssistantConversation({
  messages,
  loading,
  pendingUser,
  draft,
  phase,
  error,
  deciding,
  empty,
  onDecide,
  onRetry,
}: {
  messages: AssistantMessage[];
  loading: boolean;
  pendingUser: string | null;
  draft: string;
  phase: ChatPhase;
  error: string | null;
  deciding: boolean;
  /** Shown when there's nothing yet: the guide and suggestions. */
  empty: ReactNode;
  onDecide: (actionId: string, decision: "confirm" | "cancel") => void;
  onRetry: () => void;
}) {
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [messages.length, draft, phase, pendingUser]);

  // Confirm / Cancel go on the message that proposed a change, not on its result.
  const seen = new Set<string>();
  const firstOfAction = messages.map((m) => {
    if (m.role !== "assistant" || !m.action || seen.has(m.action.id)) return false;
    seen.add(m.action.id);
    return true;
  });

  const nothing = !loading && !messages.length && !pendingUser;
  return (
    <div className="flex-1 overflow-y-auto px-3 py-4" aria-live="polite">
      {nothing ? (
        empty
      ) : (
        <div className="space-y-3">
          {loading && <p className="text-[0.8rem] text-tx3">Loading…</p>}
          {messages.map((m, i) => (
            <AssistantMessageBubble
              key={m.id}
              message={m}
              showAction={firstOfAction[i]}
              deciding={deciding}
              onDecide={onDecide}
            />
          ))}
          {pendingUser && (
            <AssistantMessageBubble
              message={{ role: "user", content: pendingUser, action: null }}
              showAction={false}
              deciding={false}
              onDecide={onDecide}
            />
          )}
          {draft && (
            <div className="max-w-[88%] rounded-[12px] bg-surf2 px-3 py-2 text-[0.84rem] leading-[1.55] text-tx2">
              <Markdown text={draft} />
            </div>
          )}
          {!draft && <AssistantStatus phase={phase} />}
          {phase === "failed" && error && (
            <div className="rounded-[10px] border border-red-500/30 bg-red-500/5 p-3 text-[0.8rem] text-red-500">
              {error}
              {pendingUser && (
                <button type="button" onClick={onRetry} className="ml-2 font-semibold underline cursor-pointer">
                  Try again
                </button>
              )}
            </div>
          )}
        </div>
      )}
      <div ref={end} />
    </div>
  );
}
