import { useEffect, useRef } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, View, type ScrollViewInstance } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { Text } from "@/components/ui/Text";
import { useColors } from "@/theme/useColors";
import { AssistantComposer, type VoiceTurn } from "./AssistantComposer";
import { AssistantMessageBubble } from "./AssistantMessageBubble";
import { Markdown } from "./Markdown";
import { NiaMascot } from "./NiaMascot";
import { useKeyboardHeight } from "../hooks/useKeyboardHeight";
import type { NiaState } from "../utils/nia-states";
import type { AssistantMessage, ChatPhase } from "../types";

const STATUS: Partial<Record<ChatPhase, string>> = {
  connecting: "Connecting…",
  thinking: "Thinking…",
  retrieving: "Looking that up…",
  preparing_action: "Preparing a change…",
  executing: "Making the change…",
};

/**
 * Nia's full chat, for longer conversations: messages, the answer as it's
 * written, Confirm / Cancel and new conversations (web:
 * AssistantPanel + AssistantConversation). Its own modal rather than a
 * `Sheet`, so the composer stays pinned and the list follows new messages.
 * Minimizing keeps the conversation: its state lives in `Assistant`.
 */
export function AssistantChatSheet({
  state,
  speaking,
  onStopSpeaking,
  visible,
  subtitle,
  messages,
  loading,
  pendingUser,
  draft,
  phase,
  error,
  deciding,
  canListen,
  conversation,
  interim,
  voiceError,
  empty,
  onClose,
  onNew,
  onSend,
  onRetry,
  onDecide,
  onStartConversation,
  onEndConversation,
  onInterrupt,
}: {
  state: NiaState;
  speaking: boolean;
  onStopSpeaking: () => void;
  visible: boolean;
  subtitle: string;
  messages: AssistantMessage[];
  loading: boolean;
  pendingUser: string | null;
  draft: string;
  phase: ChatPhase;
  error: string | null;
  deciding: boolean;
  canListen: boolean;
  conversation: VoiceTurn | null;
  interim: string;
  voiceError: string | null;
  empty: React.ReactNode;
  onClose: () => void;
  onNew: () => void;
  onSend: (text: string) => void;
  onRetry: () => void;
  onDecide: (actionId: string, decision: "confirm" | "cancel") => void;
  onStartConversation: () => void;
  onEndConversation: () => void;
  onInterrupt: () => void;
}) {
  const c = useColors();
  const scroll = useRef<ScrollViewInstance>(null);
  // iOS: lift the composer by the keyboard itself (see useKeyboardHeight),
  // less the home-indicator space the safe area already leaves.
  const keyboard = useKeyboardHeight();
  const { bottom } = useSafeAreaInsets();
  const lift = keyboard > 0 ? Math.max(0, keyboard - bottom) : 0;
  // Keep the latest message in view above the keyboard.
  useEffect(() => {
    if (lift) scroll.current?.scrollToEnd({ animated: true });
  }, [lift]);
  const seen = new Set<string>();
  const firstOfAction = messages.map((m) => {
    if (m.role !== "assistant" || !m.action || seen.has(m.action.id)) return false;
    seen.add(m.action.id);
    return true;
  });
  const nothing = !loading && !messages.length && !pendingUser;
  const headerButton = { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" } as const;

  return (
    <Modal visible={visible} onRequestClose={onClose} animationType="slide" presentationStyle="pageSheet">
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={Platform.OS === "ios" ? ["bottom"] : ["top", "bottom"]}>
        <KeyboardAvoidingView style={{ flex: 1, paddingBottom: lift }} enabled={Platform.OS !== "ios"}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: c.brd }}>
            <NiaMascot state={state} size={36} />
            <View style={{ flex: 1, marginLeft: 6 }}>
              <Text variant="heading">Nia</Text>
              <Text variant="caption" color="tx3" numberOfLines={1}>Your NexShift assistant · {subtitle}</Text>
            </View>
            <Pressable onPress={onNew} accessibilityRole="button" accessibilityLabel="New conversation" style={headerButton}>
              <Feather name="plus" size={18} color={c.tx2} />
            </Pressable>
            {speaking && (
              <Pressable onPress={onStopSpeaking} accessibilityRole="button" accessibilityLabel="Stop speaking" style={headerButton}>
                <Feather name="square" size={16} color={c.tx2} />
              </Pressable>
            )}
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Minimize Nia" style={headerButton}>
              <Feather name="chevron-down" size={20} color={c.tx2} />
            </Pressable>
          </View>

          <ScrollView
            ref={scroll}
            contentContainerStyle={{ padding: 16, gap: 12 }}
            onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {nothing ? (
              empty
            ) : (
              <>
                {loading && <Text variant="small" color="tx3">Loading…</Text>}
                {messages.map((m, i) => (
                  <AssistantMessageBubble key={m.id} message={m} showAction={firstOfAction[i]} deciding={deciding} onDecide={onDecide} />
                ))}
                {pendingUser && (
                  <AssistantMessageBubble message={{ role: "user", content: pendingUser, action: null }} showAction={false} deciding={false} onDecide={onDecide} />
                )}
                {draft ? (
                  <View style={{ maxWidth: "88%", borderRadius: 14, padding: 10, backgroundColor: c.surf2 }}>
                    <Markdown text={draft} />
                  </View>
                ) : STATUS[phase] ? (
                  <Text variant="small" color="tx3" accessibilityLiveRegion="polite">{STATUS[phase]}</Text>
                ) : null}
                {phase === "failed" && error && (
                  <View style={{ borderRadius: 12, backgroundColor: c.redBg, padding: 12, gap: 6 }}>
                    <Text variant="small" color="red">{error}</Text>
                    {pendingUser && (
                      <Pressable onPress={onRetry} accessibilityRole="button">
                        <Text variant="small" color="red" weight="600">Try again</Text>
                      </Pressable>
                    )}
                  </View>
                )}
              </>
            )}
          </ScrollView>
          {voiceError && (
            <Text variant="caption" color="red" style={{ paddingHorizontal: 14 }}>{voiceError}</Text>
          )}
          <AssistantComposer
            disabled={phase !== "idle" && phase !== "failed"}
            canListen={canListen}
            conversation={conversation}
            interim={interim}
            onSend={onSend}
            onStartConversation={onStartConversation}
            onEndConversation={onEndConversation}
            onInterrupt={onInterrupt}
          />
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}
