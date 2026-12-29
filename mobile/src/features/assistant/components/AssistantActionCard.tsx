import { View } from "react-native";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useColors } from "@/theme/useColors";
import type { AssistantAction } from "../types";

const STATUS: Record<AssistantAction["status"], string> = {
  pending: "Waiting for your answer",
  executing: "Making the change…",
  succeeded: "Done",
  failed: "Didn’t go through",
  cancelled: "Cancelled",
  expired: "Expired: ask again for a fresh one",
};

/** A proposed change: exactly what will happen, and Confirm / Cancel while it's pending (web: AssistantActionCard). */
export function AssistantActionCard({
  action,
  deciding,
  onDecide,
}: {
  action: AssistantAction;
  deciding: boolean;
  onDecide: (decision: "confirm" | "cancel") => void;
}) {
  const c = useColors();
  const open = action.status === "pending";
  return (
    <View style={{ marginTop: 8, borderRadius: 12, borderWidth: 1, borderColor: c.accBrd, backgroundColor: c.accBg, padding: 12, gap: 6 }}>
      <Text variant="caption" color="acc" weight="600">Proposed change</Text>
      <Text variant="small">{action.summary}</Text>
      {open ? (
        <View style={{ flexDirection: "row", gap: 8, marginTop: 4 }}>
          <Button label="Confirm" icon="check" size="sm" loading={deciding} disabled={deciding} onPress={() => onDecide("confirm")} />
          <Button label="Cancel" variant="secondary" size="sm" disabled={deciding} onPress={() => onDecide("cancel")} />
        </View>
      ) : (
        <Text variant="caption" color={action.status === "failed" ? "red" : "tx3"}>{STATUS[action.status]}</Text>
      )}
    </View>
  );
}
