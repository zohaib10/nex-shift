import { View } from "react-native";
import { Text } from "@/components/ui/Text";
import { useColors } from "@/theme/useColors";
import { AssistantActionCard } from "./AssistantActionCard";
import { Markdown } from "./Markdown";
import type { AssistantMessage } from "../types";

/** One message. Hidden ones were written with access the person no longer has. */
export function AssistantMessageBubble({
  message,
  showAction,
  deciding,
  onDecide,
}: {
  message: Pick<AssistantMessage, "role" | "content" | "hidden" | "action">;
  showAction: boolean;
  deciding: boolean;
  onDecide: (actionId: string, decision: "confirm" | "cancel") => void;
}) {
  const c = useColors();
  const mine = message.role === "user";
  return (
    <View style={{ alignItems: mine ? "flex-end" : "flex-start" }}>
      <View
        style={{
          maxWidth: "88%",
          borderRadius: 14,
          paddingHorizontal: 12,
          paddingVertical: 9,
          backgroundColor: mine ? c.accBg : c.surf2,
          borderWidth: mine ? 1 : 0,
          borderColor: c.accBrd,
        }}
      >
        {message.hidden ? (
          <Text variant="small" color="tx3" style={{ fontStyle: "italic" }}>Hidden: written when you had different access.</Text>
        ) : mine ? (
          <Text variant="small">{message.content}</Text>
        ) : (
          <Markdown text={message.content ?? ""} />
        )}
        {showAction && message.action && (
          <AssistantActionCard action={message.action} deciding={deciding} onDecide={(d) => onDecide(message.action!.id, d)} />
        )}
      </View>
    </View>
  );
}
