import { ArrowRight, Check, Sparkles } from "lucide-react";
import { NiaMascot } from "./NiaMascot";
import type { AssistantTips } from "../types";

/** The setup guide and suggestions, shown in an empty conversation. Tapping one asks the assistant. */
export function AssistantGuide({
  tips,
  hidden,
  onAsk,
  onHide,
  isDismissed,
  onAcceptInvitation,
  onResumeWelcome,
}: {
  tips: AssistantTips | undefined;
  hidden: boolean;
  onAsk: (prompt: string) => void;
  onHide: (hide: boolean) => void;
  isDismissed: (key: string) => boolean;
  onAcceptInvitation: (token: string) => void;
  /** No organization and they chose to explore: bring the welcome back. */
  onResumeWelcome?: () => void;
}) {
  const steps = tips?.guide?.steps ?? [];
  const left = steps.filter((s) => !s.done).length;
  return (
    <div className="space-y-4">
      <div>
        <div className="mb-2 flex justify-center">
          <NiaMascot state="greeting" size={96} />
        </div>
        <p className="text-[0.95rem] font-semibold text-tx">Hi! I’m Nia, your NexShift assistant.</p>
        <p className="mt-1 text-[0.8rem] text-tx2">
          Ask about schedules, open shifts, availability or requests. I can also make changes after you confirm them.
        </p>
      </div>

      {!!tips?.invitations.length && (
        <div className="space-y-2">
          {tips.invitations.map((i) => (
            <div key={i.id} className="rounded-[10px] border border-acc-brd bg-acc-bg p-3">
              <p className="text-[0.8rem] text-tx">
                You’re invited to <span className="font-semibold">{i.organization}</span> as {i.role}.
              </p>
              <button
                type="button"
                onClick={() => onAcceptInvitation(i.token)}
                className="mt-2 text-[0.78rem] font-semibold text-acc hover:underline cursor-pointer"
              >
                Review and accept
              </button>
            </div>
          ))}
        </div>
      )}

      {!hidden && tips?.next && (
        <button
          type="button"
          onClick={() => onAsk(tips.next!.prompt)}
          className="flex w-full items-center justify-between gap-2 rounded-[10px] bg-acc-bg p-3 text-left text-[0.8rem] text-tx hover:bg-acc-brd cursor-pointer"
        >
          <span>
            <span className="block text-[0.68rem] font-semibold uppercase tracking-[0.08em] text-acc">Next step</span>
            {tips.next.title}
          </span>
          <ArrowRight className="h-4 w-4 shrink-0 text-acc" />
        </button>
      )}

      {!hidden && !!tips?.suggestions.length && (
        <div className="space-y-2">
          {tips.suggestions.filter((s) => !s.key.startsWith("invitation:") && !isDismissed(s.key)).slice(0, 3).map((s) => (
            <button
              key={s.key}
              type="button"
              onClick={() => onAsk(s.prompt)}
              className="flex w-full items-start gap-2 rounded-[10px] border border-brd2 bg-surf p-2.5 text-left text-[0.8rem] text-tx2 hover:border-acc-brd hover:text-tx cursor-pointer"
            >
              <Sparkles className="mt-[2px] h-3.5 w-3.5 shrink-0 text-acc" />
              {s.message}
            </button>
          ))}
        </div>
      )}

      {!hidden && steps.length > 0 && left > 0 && (
        <div className="rounded-[10px] border border-brd2 p-3">
          <div className="flex items-center justify-between">
            <p className="text-[0.78rem] font-semibold text-tx">
              Get set up · {steps.length - left}/{steps.length}
            </p>
            <button type="button" onClick={() => onHide(true)} className="text-[0.72rem] text-tx3 hover:text-tx cursor-pointer">
              Hide guide
            </button>
          </div>
          <ul className="mt-2 space-y-1">
            {steps.map((s) => (
              <li key={s.key}>
                <button
                  type="button"
                  disabled={s.done}
                  onClick={() => onAsk(s.prompt)}
                  className="flex w-full items-center gap-2 rounded-[6px] px-1 py-1 text-left text-[0.8rem] text-tx2 enabled:hover:bg-surf2 enabled:cursor-pointer disabled:text-tx3"
                >
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                      s.done ? "border-acc bg-acc text-white" : "border-brd2"
                    }`}
                  >
                    {s.done && <Check className="h-3 w-3" />}
                  </span>
                  <span className={s.done ? "line-through" : ""}>{s.title}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {hidden && (
        <button type="button" onClick={() => onHide(false)} className="text-[0.75rem] text-tx3 hover:text-tx cursor-pointer">
          Show the setup guide and suggestions
        </button>
      )}
      {!hidden && !tips?.guide && onResumeWelcome && (
        <button type="button" onClick={onResumeWelcome} className="block text-[0.75rem] text-tx3 hover:text-tx cursor-pointer">
          Get help setting up
        </button>
      )}
    </div>
  );
}
