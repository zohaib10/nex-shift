import { useState } from "react";
import { Compass, LogIn, Users } from "lucide-react";
import { NiaMascot } from "./NiaMascot";
import type { PendingInvitation } from "../types";

type Step = "choose" | "manage" | "join";

/**
 * The first thing a new person without an organization sees: Nia's welcome
 * and how they'll use NexShift. Their answer is saved (on every device), so
 * it shows once; an invitation waiting for them comes first.
 */
export function NiaWelcome({
  invitations,
  busy,
  onChoose,
  onManageWithNia,
  onManageWithForm,
  onAcceptInvitation,
}: {
  invitations: PendingInvitation[];
  busy: boolean;
  onChoose: (intent: "manage" | "join" | "explore") => void;
  onManageWithNia: () => void;
  onManageWithForm: () => void;
  onAcceptInvitation: (token: string) => void;
}) {
  const [step, setStep] = useState<Step>(invitations.length ? "join" : "choose");
  const option =
    "flex w-full items-start gap-3 rounded-[12px] border border-brd2 bg-surf p-3.5 text-left hover:border-acc-brd disabled:opacity-60 cursor-pointer";
  return (
    <div className="fixed inset-0 z-[47] flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-labelledby="nia-welcome-title">
      <div className="w-full max-w-[440px] rounded-[18px] border border-brd2 bg-bg2 p-6 shadow-2xl animate-up">
        <div className="flex flex-col items-center text-center">
          <NiaMascot state="greeting" size={132} />
          <h2 id="nia-welcome-title" className="mt-3 text-[1.1rem] font-semibold text-tx">Welcome to NexShift!</h2>
          <p className="mt-1 text-[0.86rem] text-tx2">
            I’m Nia, your NexShift assistant. I’ll help you get everything set up.
          </p>
        </div>

        {step === "choose" && (
          <div className="mt-5 space-y-2.5">
            <p className="text-[0.8rem] font-medium text-tx">How will you use NexShift?</p>
            <button type="button" disabled={busy} className={option} onClick={() => setStep("manage")}>
              <Users className="mt-0.5 h-4 w-4 shrink-0 text-acc" />
              <span>
                <span className="block text-[0.86rem] font-semibold text-tx">Manage a team</span>
                <span className="block text-[0.78rem] text-tx2">Create an organization and start managing employees and schedules.</span>
              </span>
            </button>
            <button
              type="button"
              disabled={busy}
              className={option}
              onClick={() => {
                onChoose("join");
                setStep("join");
              }}
            >
              <LogIn className="mt-0.5 h-4 w-4 shrink-0 text-acc" />
              <span>
                <span className="block text-[0.86rem] font-semibold text-tx">Join a team</span>
                <span className="block text-[0.78rem] text-tx2">Join an existing organization with the invitation you were sent.</span>
              </span>
            </button>
            <button type="button" disabled={busy} className={option} onClick={() => onChoose("explore")}>
              <Compass className="mt-0.5 h-4 w-4 shrink-0 text-acc" />
              <span>
                <span className="block text-[0.86rem] font-semibold text-tx">Explore on my own</span>
                <span className="block text-[0.78rem] text-tx2">Skip setup for now. I’ll be in the corner if you need me.</span>
              </span>
            </button>
          </div>
        )}

        {step === "manage" && (
          <div className="mt-5 space-y-2.5">
            <p className="text-[0.8rem] text-tx2">Set up your organization with me, or use the setup form.</p>
            <button
              type="button"
              disabled={busy}
              onClick={onManageWithNia}
              className="h-[40px] w-full rounded-[10px] bg-acc text-[0.86rem] font-semibold text-white cursor-pointer disabled:opacity-60 [[data-theme=dark]_&]:text-[#04120D]"
            >
              Set it up with Nia
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onManageWithForm}
              className="h-[40px] w-full rounded-[10px] border border-brd2 text-[0.86rem] text-tx2 hover:text-tx cursor-pointer"
            >
              Use the setup form
            </button>
            <button type="button" onClick={() => setStep("choose")} className="w-full text-[0.75rem] text-tx3 hover:text-tx cursor-pointer">
              Back
            </button>
          </div>
        )}

        {step === "join" && (
          <div className="mt-5 space-y-2.5">
            {invitations.length ? (
              <>
                <p className="text-[0.8rem] text-tx2">You have {invitations.length === 1 ? "an invitation" : "invitations"} waiting:</p>
                {invitations.map((i) => (
                  <div key={i.id} className="rounded-[12px] border border-acc-brd bg-acc-bg p-3">
                    <p className="text-[0.86rem] font-semibold text-tx">{i.organization}</p>
                    <p className="text-[0.75rem] text-tx2">
                      As {i.role} at {i.locations.join(", ")}
                    </p>
                    <button
                      type="button"
                      onClick={() => onAcceptInvitation(i.token)}
                      className="mt-2 h-[34px] rounded-[8px] bg-acc px-3 text-[0.8rem] font-semibold text-white cursor-pointer [[data-theme=dark]_&]:text-[#04120D]"
                    >
                      Review and accept
                    </button>
                  </div>
                ))}
              </>
            ) : (
              <p className="text-[0.82rem] text-tx2">
                Ask your manager or admin to invite this email address. The invitation arrives by email; open its link to join,
                and I’ll show it here too.
              </p>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => onChoose("join")}
              className="h-[38px] w-full rounded-[10px] border border-brd2 text-[0.84rem] text-tx2 hover:text-tx cursor-pointer"
            >
              Continue
            </button>
            {!invitations.length && (
              <button type="button" onClick={() => setStep("choose")} className="w-full text-[0.75rem] text-tx3 hover:text-tx cursor-pointer">
                Back
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
