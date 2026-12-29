import { useState } from "react";
import { AudioLines, Mic, Send, Square } from "lucide-react";

export type VoiceTurn = "listening" | "thinking" | "speaking";

const TURN_LABEL: Record<VoiceTurn, string> = {
  listening: "Listening…",
  thinking: "Nia is thinking…",
  speaking: "Nia is speaking…",
};

/**
 * The text box, and the voice conversation button where the browser
 * supports speech. In a voice conversation the box gives way to a bar
 * showing whose turn it is, with Interrupt (while Nia speaks) and End.
 * Enter sends; Shift+Enter is a new line.
 */
export function AssistantComposer({
  disabled,
  canListen,
  conversation,
  interim,
  onSend,
  onStartConversation,
  onEndConversation,
  onInterrupt,
}: {
  disabled: boolean;
  canListen: boolean;
  /** Set while a voice conversation is on. */
  conversation: VoiceTurn | null;
  interim: string;
  onSend: (text: string) => void;
  onStartConversation: () => void;
  onEndConversation: () => void;
  onInterrupt: () => void;
}) {
  const [text, setText] = useState("");
  const submit = () => {
    if (!text.trim() || disabled) return;
    onSend(text);
    setText("");
  };

  if (conversation) {
    return (
      <div className="flex items-center gap-3 border-t border-brd p-3" role="status" aria-live="polite">
        <span
          className={`flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-full ${
            conversation === "listening" ? "bg-red-500/10 text-red-500 animate-pulse" : "bg-acc-bg text-acc"
          }`}
        >
          {conversation === "listening" ? <Mic className="h-4 w-4" /> : <AudioLines className="h-4 w-4" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[0.8rem] font-semibold text-tx">{TURN_LABEL[conversation]}</p>
          <p className="truncate text-[0.75rem] text-tx3">
            {conversation === "listening" ? interim || "Go ahead, I’m listening." : "Voice conversation on"}
          </p>
        </div>
        {conversation === "speaking" && (
          <button
            type="button"
            onClick={onInterrupt}
            className="h-[34px] rounded-[8px] border border-brd2 px-3 text-[0.78rem] text-tx2 hover:text-tx cursor-pointer"
          >
            Interrupt
          </button>
        )}
        <button
          type="button"
          onClick={onEndConversation}
          aria-label="End voice conversation"
          className="inline-flex h-[34px] items-center gap-1.5 rounded-[8px] bg-red-500 px-3 text-[0.78rem] font-semibold text-white cursor-pointer"
        >
          <Square className="h-3.5 w-3.5" />
          End
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-end gap-2 border-t border-brd p-3">
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            submit();
          }
        }}
        rows={1}
        maxLength={4000}
        placeholder="Ask Nia anything..."
        aria-label="Message Nia"
        className="max-h-[120px] min-h-[38px] flex-1 resize-none rounded-[10px] border border-brd2 bg-surf px-3 py-2 text-[0.84rem] text-tx outline-none placeholder:text-tx3 focus:border-acc-brd [field-sizing:content]"
      />
      {canListen && (
        <button
          type="button"
          onClick={onStartConversation}
          disabled={disabled}
          aria-label="Start a voice conversation with Nia"
          title="Voice conversation"
          className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[10px] border border-brd2 text-tx2 hover:text-tx cursor-pointer disabled:opacity-50"
        >
          <Mic className="h-4 w-4" />
        </button>
      )}
      <button
        type="button"
        onClick={submit}
        disabled={disabled || !text.trim()}
        aria-label="Send"
        className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[10px] bg-acc text-white disabled:opacity-40 cursor-pointer [[data-theme=dark]_&]:text-[#04120D]"
      >
        <Send className="h-4 w-4" />
      </button>
    </div>
  );
}
