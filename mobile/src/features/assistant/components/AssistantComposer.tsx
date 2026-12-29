import { useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { Text } from "@/components/ui/Text";
import { useColors } from "@/theme/useColors";
import { fontFor } from "@/theme/fonts";

export type VoiceTurn = "listening" | "thinking" | "speaking";

const TURN_LABEL: Record<VoiceTurn, string> = {
  listening: "Listening…",
  thinking: "Nia is thinking…",
  speaking: "Nia is speaking…",
};

/**
 * The text box, and the voice conversation button when the build has speech
 * recognition (web: AssistantComposer). In a voice conversation the box
 * gives way to a bar showing whose turn it is, with Interrupt and End.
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
  conversation: VoiceTurn | null;
  interim: string;
  onSend: (text: string) => void;
  onStartConversation: () => void;
  onEndConversation: () => void;
  onInterrupt: () => void;
}) {
  const c = useColors();
  const [text, setText] = useState("");
  const submit = () => {
    if (!text.trim() || disabled) return;
    onSend(text);
    setText("");
  };
  const square = { width: 42, height: 42, borderRadius: 12, alignItems: "center", justifyContent: "center" } as const;

  if (conversation) {
    return (
      <View
        accessibilityLiveRegion="polite"
        style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderTopWidth: 1, borderTopColor: c.brd }}
      >
        <View style={{ ...square, borderRadius: 21, backgroundColor: conversation === "listening" ? c.redBg : c.accBg }}>
          <Feather name={conversation === "listening" ? "mic" : "volume-2"} size={18} color={conversation === "listening" ? c.red : c.acc} />
        </View>
        <View style={{ flex: 1 }}>
          <Text variant="small" weight="600">{TURN_LABEL[conversation]}</Text>
          <Text variant="caption" color="tx3" numberOfLines={1}>
            {conversation === "listening" ? interim || "Go ahead, I’m listening." : "Voice conversation on"}
          </Text>
        </View>
        {conversation === "speaking" && (
          <Pressable
            onPress={onInterrupt}
            accessibilityRole="button"
            style={{ height: 36, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: c.brd2, justifyContent: "center" }}
          >
            <Text variant="small" color="tx2">Interrupt</Text>
          </Pressable>
        )}
        <Pressable
          onPress={onEndConversation}
          accessibilityRole="button"
          accessibilityLabel="End voice conversation"
          style={{ height: 36, paddingHorizontal: 12, borderRadius: 10, backgroundColor: c.red, flexDirection: "row", alignItems: "center", gap: 6 }}
        >
          <Feather name="square" size={13} color={c.onAcc} />
          <Text variant="small" weight="600" style={{ color: c.onAcc }}>End</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8, padding: 12, borderTopWidth: 1, borderTopColor: c.brd }}>
      <TextInput
        value={text}
        onChangeText={setText}
        multiline
        maxLength={4000}
        placeholder="Ask Nia anything..."
        placeholderTextColor={c.tx3}
        accessibilityLabel="Message Nia"
        style={{
          flex: 1,
          minHeight: 42,
          maxHeight: 120,
          borderRadius: 12,
          borderWidth: 1,
          borderColor: c.brd2,
          backgroundColor: c.surf,
          color: c.tx,
          paddingHorizontal: 12,
          paddingTop: 11,
          paddingBottom: 11,
          fontSize: 15,
          fontFamily: fontFor("400"),
        }}
      />
      {canListen && (
        <Pressable
          onPress={onStartConversation}
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel="Start a voice conversation with Nia"
          style={{ ...square, borderWidth: 1, borderColor: c.brd2, opacity: disabled ? 0.5 : 1 }}
        >
          <Feather name="mic" size={18} color={c.tx2} />
        </Pressable>
      )}
      <Pressable
        onPress={submit}
        disabled={disabled || !text.trim()}
        accessibilityRole="button"
        accessibilityLabel="Send"
        style={{ ...square, backgroundColor: c.acc, opacity: disabled || !text.trim() ? 0.4 : 1 }}
      >
        <Feather name="send" size={18} color={c.onAcc} />
      </Pressable>
    </View>
  );
}
