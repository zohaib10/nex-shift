import type { ReactNode } from "react";
import { ChevronDown, Maximize2, Minimize2, Plus, Square, X } from "lucide-react";
import { NiaMascot } from "./NiaMascot";
import type { NiaState } from "../utils/nia-states";

const iconButton =
  "flex h-[30px] w-[30px] items-center justify-center rounded-[8px] text-tx3 hover:bg-surf2 hover:text-tx cursor-pointer aria-pressed:text-acc";

/**
 * Nia's window: docked bottom-right, expandable, full screen on phones.
 * Not modal, so the page stays usable beside it. Minimizing and closing
 * both keep the conversation (it's saved, and the chat state stays).
 */
export function AssistantPanel({
  state,
  onNudge,
  speaking,
  onStopSpeaking,
  onMinimize,
  expanded,
  subtitle,
  onToggleExpand,
  onNew,
  onClose,
  children,
}: {
  state: NiaState;
  /** Any click or key in the panel counts as interacting with Nia. */
  onNudge: () => void;
  speaking: boolean;
  onStopSpeaking: () => void;
  onMinimize: () => void;
  expanded: boolean;
  subtitle: string;
  onToggleExpand: () => void;
  onNew: () => void;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <section
      aria-label="Nia, your NexShift assistant"
      onPointerDownCapture={onNudge}
      onKeyDownCapture={onNudge}
      className={`fixed z-[46] flex flex-col overflow-hidden border border-brd2 bg-bg2 shadow-2xl inset-0 sm:inset-auto sm:bottom-4 sm:right-4 sm:rounded-[16px] ${
        expanded ? "sm:h-[min(820px,calc(100svh-32px))] sm:w-[min(760px,calc(100vw-32px))]" : "sm:h-[min(600px,calc(100svh-32px))] sm:w-[390px]"
      }`}
    >
      <header className="flex items-center gap-2 border-b border-brd px-3 py-2.5">
        <NiaMascot state={state} size={48} />
        <div className="min-w-0 flex-1">
          <p className="text-[0.88rem] font-semibold text-tx">Nia</p>
          <p className="truncate text-[0.7rem] text-tx3">Your NexShift assistant · {subtitle}</p>
        </div>
        {speaking && (
          <button type="button" onClick={onStopSpeaking} className={iconButton} aria-label="Stop speaking" title="Stop speaking">
            <Square className="h-4 w-4" />
          </button>
        )}
        <button type="button" onClick={onNew} className={iconButton} aria-label="New conversation" title="New conversation">
          <Plus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onToggleExpand}
          className={`${iconButton} hidden sm:flex`}
          aria-label={expanded ? "Make smaller" : "Make larger"}
        >
          {expanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
        </button>
        <button type="button" onClick={onMinimize} className={iconButton} aria-label="Minimize Nia" title="Minimize">
          <ChevronDown className="h-4 w-4" />
        </button>
        <button type="button" onClick={onClose} className={iconButton} aria-label="Close Nia" title="Close">
          <X className="h-4 w-4" />
        </button>
      </header>
      {children}
    </section>
  );
}
