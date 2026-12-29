import { LoaderCircle } from "lucide-react";
import type { ChatPhase } from "../types";

const LABEL: Partial<Record<ChatPhase, string>> = {
  connecting: "Connecting…",
  thinking: "Thinking…",
  retrieving: "Looking that up…",
  preparing_action: "Preparing a change…",
  executing: "Making the change…",
};

/** What the assistant is doing right now; never its reasoning. */
export function AssistantStatus({ phase }: { phase: ChatPhase }) {
  const label = LABEL[phase];
  if (!label) return null;
  return (
    <div className="flex items-center gap-2 text-[0.78rem] text-tx3" role="status" aria-live="polite">
      <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
      {label}
    </div>
  );
}
