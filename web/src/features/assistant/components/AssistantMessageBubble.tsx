import { Markdown } from "./Markdown";
import { AssistantActionCard } from "./AssistantActionCard";
import type { AssistantMessage } from "../types";

/** One message. Hidden ones were written with access the person no longer has. */
export function AssistantMessageBubble({
  message,
  showAction,
  deciding,
  onDecide,
}: {
  message: Pick<AssistantMessage, "role" | "content" | "hidden" | "action">;
  showAction: boolean;
  deciding: boolean;
  onDecide: (actionId: string, decision: "confirm" | "cancel") => void;
}) {
  const mine = message.role === "user";
  return (
    <div className={`flex ${mine ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[88%] rounded-[12px] px-3 py-2 text-[0.84rem] leading-[1.55] ${
          mine ? "bg-acc-bg border border-acc-brd text-tx" : "bg-surf2 text-tx2"
        }`}
      >
        {message.hidden ? (
          <p className="italic text-tx3">Hidden: written when you had different access.</p>
        ) : mine ? (
          <p className="whitespace-pre-wrap">{message.content}</p>
        ) : (
          <Markdown text={message.content ?? ""} />
        )}
        {showAction && message.action && (
          <AssistantActionCard
            action={message.action}
            deciding={deciding}
            onDecide={(d) => onDecide(message.action!.id, d)}
          />
        )}
      </div>
    </div>
  );
}
