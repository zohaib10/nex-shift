import { Pressable, View, useWindowDimensions } from "react-native";
import { Feather } from "@expo/vector-icons";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useColors } from "@/theme/useColors";

/**
 * A short line above the mascot: a suggestion, a short answer, or a change
 * waiting for Confirm / Cancel. Tapping the text opens the full chat.
 */
export function SpeechBubble({
  text,
  decision,
  onOpen,
  onDismiss,
}: {
  text: string;
  decision?: { busy: boolean; onDecide: (d: "confirm" | "cancel") => void };
  onOpen: () => void;
  onDismiss: () => void;
}) {
  const c = useColors();
  // A set width, not just a maximum: it sits in a right-aligned column, so it
  // would otherwise shrink to the close button and squeeze the text to nothing.
  const { width } = useWindowDimensions();
  return (
    <View
      style={{
        width: Math.min(260, width - 32),
        borderRadius: 14,
        borderWidth: 1,
        borderColor: c.brd2,
        backgroundColor: c.surf,
        padding: 12,
        gap: 8,
        shadowColor: "#000",
        shadowOpacity: 0.15,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 4 },
        elevation: 6,
      }}
    >
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Pressable onPress={onOpen} accessibilityRole="button" accessibilityHint="Opens the assistant" style={{ flex: 1 }}>
          <Text variant="small" color="tx2" numberOfLines={5}>{text}</Text>
        </Pressable>
        <Pressable onPress={onDismiss} accessibilityRole="button" accessibilityLabel="Dismiss" hitSlop={10}>
          <Feather name="x" size={14} color={c.tx3} />
        </Pressable>
      </View>
      {decision && (
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Button label="Confirm" size="sm" icon="check" loading={decision.busy} disabled={decision.busy} onPress={() => decision.onDecide("confirm")} />
          <Button label="Cancel" size="sm" variant="secondary" disabled={decision.busy} onPress={() => decision.onDecide("cancel")} />
        </View>
      )}
    </View>
  );
}
