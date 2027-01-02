"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useOrg } from "@/context/OrgContext";
import { track } from "@/lib/analytics";
import { useDashboardCards } from "@/features/settings/hooks/usePreferences";
import { AssistantComposer } from "./AssistantComposer";
import { AssistantConversation } from "./AssistantConversation";
import { AssistantGuide } from "./AssistantGuide";
import { AssistantLauncher } from "./AssistantLauncher";
import { AssistantPanel } from "./AssistantPanel";
import { NiaWelcome } from "./NiaWelcome";
import { useAssistantChat } from "../hooks/useAssistantChat";
import {
  useActionDecision,
  useAssistantStatus,
  useAssistantTips,
  useConversationMessages,
} from "../hooks/useAssistantQueries";
import { useDismissedTips } from "../hooks/useDismissedTips";
import { useSetNiaOnboarding } from "../hooks/useNiaOnboarding";
import { useSleepy } from "../hooks/useSleepy";
import { useSpeech } from "../hooks/useSpeech";
import { DEFAULT_VOICE_PREFS } from "../hooks/useVoicePrefs";
import { useVoiceConversation } from "../hooks/useVoiceConversation";
import { useSwitchToNewOrganization } from "../hooks/useSwitchToNewOrganization";
import type { NiaState } from "../utils/nia-states";
import { screenFromPath } from "../utils/screen";
import { onAskNia } from "../utils/ask";
import { errorMessage } from "../utils/stream";
import type { AssistantAction, AssistantScope } from "../types";

/**
 * Nia, on every dashboard page: in the bottom-right corner, opening a chat
 * for the organization and location selected in the sidebar (or none, for
 * someone who hasn't joined or created one yet). New people get the welcome
 * first. Hidden when the backend has the assistant turned off. Switching
 * organization or location starts a new conversation; history lists only
 * that scope's. Answers are read aloud only in a voice conversation; typed ones and suggestions stay text.
 */
export function Assistant() {
  const router = useRouter();
  const pathname = usePathname();
  const { activeOrg, activeLocId } = useOrg();
  const status = useAssistantStatus();
  const enabled = !!status.data?.enabled;
  const scope = useMemo<AssistantScope>(
    () => (activeOrg ? { orgId: activeOrg.id, ...(activeLocId ? { locationId: activeLocId } : {}) } : {}),
    [activeOrg, activeLocId],
  );
  const location = activeOrg?.locations.find((l) => l.id === activeLocId);
  const subtitle = activeOrg ? `${activeOrg.name} · ${location?.name ?? "All locations"}` : "Getting started";

  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [flash, setFlash] = useState<NiaState | null>(null);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const speech = useSpeech(DEFAULT_VOICE_PREFS);
  const { isHidden, setHidden } = useDashboardCards();
  const guideHidden = isHidden("assistantGuide");
  const tips = useAssistantTips(scope, enabled);
  const tipsSeen = useDismissedTips();
  const setIntent = useSetNiaOnboarding();
  const switchToOrg = useSwitchToNewOrganization();

  const showFlash = useCallback((s: NiaState, ms = 1800) => {
    if (flashTimer.current) clearTimeout(flashTimer.current);
    setFlash(s);
    flashTimer.current = setTimeout(() => setFlash(null), ms);
  }, []);

  /** After the backend confirms a change: celebrate, and move to a new organization. */
  const afterAction = useCallback(
    (action?: AssistantAction) => {
      if (!action) return;
      if (action.status === "succeeded") showFlash("success");
      if (action.status === "failed") showFlash("error");
      if (action.createdOrganizationId) void switchToOrg(action.createdOrganizationId);
    },
    [showFlash, switchToOrg],
  );
  // Set below, once the voice conversation exists: it reads answers and listens again.
  const answeredInConversation = useRef<(text: string) => boolean>(() => false);
  const onAnswer = useCallback(
    (text: string, action?: AssistantAction) => {
      afterAction(action);
      // Spoken questions get spoken answers: only in a voice conversation does
      // she read the answer aloud (then listen again). Typed ones stay text.
      answeredInConversation.current(text);
    },
    [afterAction],
  );
  const chat = useAssistantChat(scope, onAnswer, screenFromPath(pathname));
  // Spoken messages get a spoken-style answer (shorter, no lists).
  const sendSpoken = useCallback((text: string) => chat.send(text, { voice: true }), [chat]);
  const conversation = useVoiceConversation(speech, sendSpoken);
  const readAndListen = conversation.answered;
  useEffect(() => {
    answeredInConversation.current = (text) => readAndListen(text);
  }, [readAndListen]);
  const messages = useConversationMessages(chat.conversationId);
  const waiting = chat.waiting(messages.data);
  const decision = useActionDecision(chat.conversationId);

  const awake: NiaState = speech.listening
    ? "listening"
    : chat.phase === "responding" || speech.speaking
      ? "speaking"
      : chat.busy || decision.isPending
        ? "thinking"
        : chat.phase === "failed"
          ? "error"
          : (flash ?? "idle");
  // Dozes after a while untouched, only when she'd be idle anyway.
  const sleep = useSleepy(enabled && awake === "idle" && !conversation.active);
  /** Any interaction with Nia: she wakes (with a quick hello if she was asleep). */
  const nudge = () => {
    if (sleep.asleep) showFlash("greeting", 1200);
    sleep.wake();
  };
  /** Hovering (or focusing) Nia while she's idle or dozing: a little cheer. */
  const onHover = () => {
    if ((awake === "idle" && !flash) || sleep.asleep) showFlash("success", 1600);
    sleep.wake();
  };

  // "Ask Nia" from another page (utils/ask.ts): open and send it as a typed question.
  const { send } = chat;
  useEffect(
    () =>
      onAskNia((message) => {
        setOpen(true);
        void send(message);
      }),
    [send],
  );

  if (!enabled) return null;
  const state: NiaState = sleep.asleep ? "sleepy" : awake;

  const suggestion = guideHidden
    ? undefined
    : tips.data?.suggestions.find((s) => !tipsSeen.isDismissed(s.key));

  const openPanel = () => {
    nudge();
    setOpen(true);
    track("FEATURE_USED", { organizationId: scope.orgId, locationId: scope.locationId, metadata: { feature: "assistant_opened" } });
  };
  const close = () => {
    conversation.end();
    speech.stopAll();
    setOpen(false);
  };
  const ask = (text: string) => {
    if (!open) openPanel();
    void chat.send(text);
  };
  const decide = (id: string, d: "confirm" | "cancel") =>
    decision.mutate(
      { id, decision: d },
      {
        onSuccess: (r) => {
          afterAction(r.action);
          // Read aloud only when confirmed in a voice conversation.
          if (r.message) conversation.answered(r.message.content);
        },
        onError: () => showFlash("error"),
      },
    );
  const acceptInvitation = (token: string) => router.push(`/invite?token=${encodeURIComponent(token)}`);

  const welcome =
    tips.data?.welcome && !activeOrg ? (
      <NiaWelcome
        invitations={tips.data.invitations}
        busy={setIntent.isPending}
        onChoose={(intent) => setIntent.mutate(intent)}
        onManageWithNia={() => {
          setIntent.mutate("manage");
          openPanel();
          void chat.send("Help me create my organization.");
        }}
        onManageWithForm={() => {
          setIntent.mutate("manage");
          router.push("/onboarding");
        }}
        onAcceptInvitation={(token) => {
          setIntent.mutate("join");
          acceptInvitation(token);
        }}
      />
    ) : null;

  if (!open) {
    return (
      <>
        {welcome}
        <AssistantLauncher
          state={state}
          onNudge={onHover}
          suggestion={welcome ? null : (suggestion?.message ?? null)}
          onOpen={openPanel}
          onDismissSuggestion={() => suggestion && tipsSeen.dismiss(suggestion.key)}
        />
      </>
    );
  }

  return (
    <>
      {welcome}
      <AssistantPanel
        state={state}
        onNudge={nudge}
        speaking={speech.speaking}
        onStopSpeaking={conversation.active ? conversation.end : speech.stopAll}
        onMinimize={close}
        expanded={expanded}
        subtitle={subtitle}
        onToggleExpand={() => setExpanded((e) => !e)}
        onNew={() => chat.open(null)}
        onClose={close}
      >
        <AssistantConversation
            messages={messages.data ?? []}
            loading={messages.isLoading && !!chat.conversationId}
            pendingUser={waiting.pendingUser}
            draft={waiting.draft}
            phase={decision.isPending ? "executing" : chat.phase}
            error={chat.error ?? (decision.error ? errorMessage(decision.error) : null)}
            deciding={decision.isPending}
            onDecide={decide}
            onRetry={chat.retry}
            empty={
              <AssistantGuide
                tips={tips.data}
                hidden={guideHidden}
                onAsk={ask}
                onHide={(hide) => setHidden("assistantGuide", hide)}
                isDismissed={tipsSeen.isDismissed}
                onAcceptInvitation={acceptInvitation}
                onResumeWelcome={!activeOrg && tips.data?.intent === "explore" ? () => setIntent.mutate(null) : undefined}
              />
            }
          />
        {speech.error && <p className="px-3 pb-1 text-[0.72rem] text-red-500">{speech.error}</p>}
        <AssistantComposer
          disabled={chat.busy || decision.isPending}
          canListen={speech.canListen}
          conversation={
            conversation.active
              ? speech.listening
                ? "listening"
                : speech.speaking
                  ? "speaking"
                  : "thinking"
              : null
          }
          interim={speech.interim}
          onSend={ask}
          onStartConversation={conversation.start}
          onEndConversation={conversation.end}
          onInterrupt={conversation.interrupt}
        />
      </AssistantPanel>
    </>
  );
}
