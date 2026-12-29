import { X } from "lucide-react";
import { NiaMascot } from "./NiaMascot";
import type { NiaState } from "../utils/nia-states";

/** Nia in the corner: opens the panel, with one short suggestion (never read aloud) when there's one. */
export function AssistantLauncher({
  state,
  onNudge,
  suggestion,
  onOpen,
  onDismissSuggestion,
}: {
  state: NiaState;
  /** Hovering or focusing Nia: she wakes, and waves or cheers. */
  onNudge: () => void;
  suggestion: string | null;
  onOpen: () => void;
  onDismissSuggestion: () => void;
}) {
  return (
    <div className="fixed bottom-4 right-4 z-[45] flex flex-col items-end gap-2 pointer-events-none">
      {suggestion && (
        <div className="pointer-events-auto relative flex max-w-[260px] items-start gap-2 rounded-[14px] border border-brd2 bg-surf p-3 text-[0.78rem] text-tx2 shadow-lg animate-up after:absolute after:-bottom-[6px] after:right-10 after:h-3 after:w-3 after:rotate-45 after:border-b after:border-r after:border-brd2 after:bg-surf">
          <button type="button" onClick={onOpen} className="text-left cursor-pointer">
            {suggestion}
          </button>
          <button type="button" onClick={onDismissSuggestion} aria-label="Dismiss" className="text-tx3 hover:text-tx cursor-pointer">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
      <button
        type="button"
        onClick={onOpen}
        onPointerEnter={onNudge}
        onFocus={onNudge}
        aria-label="Open Nia, your NexShift assistant"
        className="pointer-events-auto flex h-[96px] w-[96px] items-center justify-center rounded-full transition-transform hover:-translate-y-[2px] focus-visible:outline-2 focus-visible:outline-acc cursor-pointer [filter:drop-shadow(0_6px_14px_rgba(0,0,0,0.18))]"
      >
        <NiaMascot state={state} size={96} />
      </button>
    </div>
  );
}
