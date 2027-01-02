import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Keyboard } from "react-native";
import { router, usePathname } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { WEB_URL } from "@/lib/env";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useOrg } from "@/context/OrgContext";
import { track } from "@/lib/analytics";
import { AssistantChatSheet } from "./AssistantChatSheet";
import { AssistantGuide } from "./AssistantGuide";
import { useTabBarHeight } from "@/lib/tab-bar";
import { AssistantMascot } from "./AssistantMascot";
import { NiaWelcome } from "./NiaWelcome";
import { SpeechBubble } from "./SpeechBubble";
import type { MascotState } from "./RobotMascot";
import { useAssistantChat } from "../hooks/useAssistantChat";
import {
  useActionDecision,
  useAssistantStatus,
  useAssistantTips,
  useConversationMessages,
} from "../hooks/useAssistantQueries";
import { useDismissedTips } from "../hooks/useDismissedTips";
import { useGuidePreference } from "../hooks/useGuidePreference";
import { useSetNiaOnboarding } from "../hooks/useNiaOnboarding";
import { useSwitchToNewOrganization } from "../hooks/useSwitchToNewOrganization";
import { useVoice } from "../hooks/useVoice";
import { DEFAULT_VOICE_PREFS } from "../hooks/useVoicePrefs";
import { useVoiceConversation } from "../hooks/useVoiceConversation";
import { speakable } from "../utils/markdown";
import { errorMessage } from "../utils/stream";
import type { AssistantAction, AssistantScope } from "../types";

/** Roughly the tab bar's height above the safe area, so the mascot sits just over it. */
const TAB_BAR = 49;
const BUBBLE_MAX = 180;
const SCREENS = ["schedule", "requests", "availability", "me", "team", "locations", "settings"];

/** The backend's screen hint (ChatDto.screen) from an app path. */
const screenFromPath = (path: string) => {
  const part = path.split("/")[1] ?? "";
  return !part ? "home" : SCREENS.includes(part) ? part : "other";
};

/**
 * Nia on the phone, mounted once in (app)/_layout so she stays put across
 * tabs: docked at the edge, her speech bubble and the full chat. Same
 * backend and conversations as the web (web: features/assistant/Assistant),
 * scoped to the organization and location selected in the app, or to none
 * for someone who hasn't joined or created one (they get the welcome
 * first). Out of the way while typing and on the setup form, and not shown
 * at all when the backend has the assistant off. Unmounts on sign out,
 * which stops the microphone and speech. Answers are read aloud only in a
 * voice conversation (spoken questions); typed ones and suggestions stay text.
 */
export function Assistant() {
  const insets = useSafeAreaInsets();
  // Measured by the tabs layout; the usual height until then.
  const tabBar = useTabBarHeight();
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

  const [revealed, setRevealed] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [keyboard, setKeyboard] = useState(false);
  const [flash, setFlash] = useState<MascotState | null>(null);
  const [said, setSaid] = useState<{ text: string; action?: AssistantAction } | null>(null);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const voice = useVoice(DEFAULT_VOICE_PREFS);
  const guide = useGuidePreference();
  const tips = useAssistantTips(scope, enabled);
  const tipsSeen = useDismissedTips();
  const setIntent = useSetNiaOnboarding();
  const switchToOrg = useSwitchToNewOrganization();

  const showFlash = useCallback((s: MascotState, ms = 1600) => {
    if (flashTimer.current) clearTimeout(flashTimer.current);
    setFlash(s);
    flashTimer.current = setTimeout(() => setFlash(null), ms);
  }, []);

  /** Only once the backend says a change succeeded: celebrate, and move to a new organization. */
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
      setSaid({ text, action });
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
  const conversation = useVoiceConversation(voice, sendSpoken);
  const readAndListen = conversation.answered;
  useEffect(() => {
    answeredInConversation.current = (text) => readAndListen(text);
  }, [readAndListen]);
  const messages = useConversationMessages(chat.conversationId);
  const waiting = chat.waiting(messages.data);
  const decision = useActionDecision(chat.conversationId);

  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", () => setKeyboard(true));
    const hide = Keyboard.addListener("keyboardDidHide", () => setKeyboard(false));
    return () => {
      show.remove();
      hide.remove();
      if (flashTimer.current) clearTimeout(flashTimer.current);
    };
  }, []);

  if (!enabled || pathname.startsWith("/onboarding")) return null;

  const mascotState: MascotState = voice.listening
    ? "listening"
    : chat.phase === "responding" || voice.speaking
      ? "speaking"
      : chat.busy || decision.isPending
        ? "thinking"
        : chat.phase === "failed"
          ? "error"
          : (flash ?? "idle");

  const ask = (text: string) => {
    void chat.send(text);
  };
  const decide = (id: string, d: "confirm" | "cancel") =>
    decision.mutate(
      { id, decision: d },
      {
        onSuccess: (r) => {
          // A follow-up offer (publish the new drafts) gets its Confirm / Cancel in the bubble.
          setSaid(r.message ? { text: r.message.content, action: r.next } : null);
          afterAction(r.action);
          // Read aloud only when confirmed in a voice conversation.
          if (r.message) conversation.answered(r.message.content);
        },
        onError: () => showFlash("error"),
      },
    );
  const openChat = () => {
    setChatOpen(true);
    setRevealed(false);
    track("FEATURE_USED", { organizationId: scope.orgId, locationId: scope.locationId, metadata: { feature: "assistant_opened" } });
  };
  /** The existing invite page on the web (accepting stays there); then reload the org list. */
  const acceptInvitation = async (token: string) => {
    await WebBrowser.openBrowserAsync(`${WEB_URL}/invite?token=${encodeURIComponent(token)}`);
    await switchToOrg();
    await tips.refetch();
  };
  /** Tapping the revealed mascot: start a voice conversation, or end the one going on. */
  const talk = () => {
    if (conversation.active) return conversation.end();
    if (!voice.canListen) return openChat();
    setSaid(null);
    conversation.start();
  };

  // The bubble: a change waiting for an answer, a short reply, an error, or a suggestion.
  const pending = said?.action?.status === "pending" ? said.action : null;
  const suggestion = guide.hidden ? undefined : tips.data?.suggestions.find((x) => !tipsSeen.isDismissed(x.key));
  const bubbleText = pending
    ? pending.summary
    : said
      ? said.text.length > BUBBLE_MAX
        ? `${speakable(said.text).slice(0, BUBBLE_MAX - 30).trim()}… Open the chat for the rest.`
        : speakable(said.text)
      : chat.phase === "failed" && chat.error
        ? chat.error
        : voice.error
          ? voice.error
          : suggestion
            ? suggestion.message
            : null;
  const welcome = !!tips.data?.welcome && !activeOrg;

  return (
    <>
      {welcome && tips.data && (
        <NiaWelcome
          invitations={tips.data.invitations}
          busy={setIntent.isPending}
          onChoose={(intent) => setIntent.mutate(intent)}
          onManageWithNia={() => {
            setIntent.mutate("manage");
            openChat();
            ask("Help me create my organization.");
          }}
          onManageWithForm={() => {
            setIntent.mutate("manage");
            router.push("/onboarding");
          }}
          onAcceptInvitation={(token) => {
            setIntent.mutate("join");
            void acceptInvitation(token);
          }}
        />
      )}
      {!keyboard && !chatOpen && !welcome && (
        <AssistantMascot
          state={mascotState}
          revealed={revealed}
          bottom={(tabBar || insets.bottom + TAB_BAR) + 16}
          onReveal={() => {
            setRevealed(true);
            showFlash("greeting", 1200);
          }}
          onDock={() => {
            setRevealed(false);
            conversation.end();
          }}
          onTalk={talk}
          onOpenChat={openChat}
          bubble={
            bubbleText ? (
              <SpeechBubble
                text={bubbleText}
                onOpen={() => {
                  if (!said && suggestion) ask(suggestion.prompt);
                  openChat();
                }}
                onDismiss={() => {
                  if (said) setSaid(null);
                  else if (suggestion) tipsSeen.dismiss(suggestion.key);
                }}
                decision={pending ? { busy: decision.isPending, onDecide: (d) => decide(pending.id, d) } : undefined}
              />
            ) : null
          }
        />
      )}
      <AssistantChatSheet
        state={mascotState}
        speaking={voice.speaking}
        onStopSpeaking={() => (conversation.active ? conversation.end() : void voice.stopSpeaking())}
        visible={chatOpen}
        subtitle={subtitle}
        messages={messages.data ?? []}
        loading={messages.isLoading && !!chat.conversationId}
        pendingUser={waiting.pendingUser}
        draft={waiting.draft}
        phase={decision.isPending ? "executing" : chat.phase}
        error={chat.error ?? (decision.error ? errorMessage(decision.error) : null)}
        deciding={decision.isPending}
        canListen={voice.canListen}
        conversation={conversation.active ? (voice.listening ? "listening" : voice.speaking ? "speaking" : "thinking") : null}
        interim={voice.interim}
        voiceError={voice.error}
        empty={
          <AssistantGuide
            tips={tips.data}
            hidden={guide.hidden}
            onAsk={ask}
            onHide={guide.setHidden}
            isDismissed={tipsSeen.isDismissed}
            onAcceptInvitation={(token) => void acceptInvitation(token)}
            onResumeWelcome={!activeOrg && tips.data?.intent === "explore" ? () => setIntent.mutate(null) : undefined}
          />
        }
        onClose={() => {
          conversation.end();
          setChatOpen(false);
        }}
        onNew={() => {
          chat.open(null);
          setSaid(null);
        }}
        onSend={ask}
        onRetry={chat.retry}
        onDecide={decide}
        onStartConversation={conversation.start}
        onEndConversation={conversation.end}
        onInterrupt={conversation.interrupt}
      />
    </>
  );
}
