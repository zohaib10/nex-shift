import { ActivityIndicator, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useColors } from "@/theme/useColors";
import { Button } from "./Button";
import { Card } from "./Card";
import { Text } from "./Text";

export function Loading() {
  const c = useColors();
  return (
    <View style={{ paddingVertical: 40, alignItems: "center" }}>
      <ActivityIndicator color={c.acc} />
    </View>
  );
}

export function ErrorText({ message }: { message: string | null | undefined }) {
  if (!message) return null;
  return <Text variant="small" color="red">{message}</Text>;
}

/**
 * "Nothing here yet": an icon, a title, a hint, and optionally an action.
 * In a card by default; `framed={false}` sits on the page, centred (a whole
 * screen that's empty). `icon` is a Feather icon name.
 */
export function EmptyState({
  icon,
  title,
  hint,
  action,
  framed = true,
}: {
  icon: React.ComponentProps<typeof Feather>["name"];
  title: string;
  hint?: string;
  action?: { label: string; onPress: () => void };
  framed?: boolean;
}) {
  const c = useColors();
  const body = (
    <>
      <View style={{ width: framed ? 40 : 72, height: framed ? 40 : 72, borderRadius: framed ? 10 : 36, backgroundColor: c.accBg, alignItems: "center", justifyContent: "center", marginBottom: framed ? 6 : 10 }}>
        <Feather name={icon} size={framed ? 18 : 28} color={c.acc} />
      </View>
      <Text variant="heading" style={{ textAlign: "center" }}>{title}</Text>
      {hint && <Text variant="small" color="tx2" style={{ textAlign: "center", maxWidth: 300 }}>{hint}</Text>}
      {action && <Button label={action.label} onPress={action.onPress} style={{ marginTop: 10, minWidth: 200 }} />}
    </>
  );
  return framed ? (
    <Card style={{ alignItems: "center", paddingVertical: 28, gap: 6 }}>{body}</Card>
  ) : (
    <View style={{ alignItems: "center", paddingVertical: 40, paddingHorizontal: 16, gap: 6 }}>{body}</View>
  );
}

/** A section title with an optional count and hint. */
export function SectionTitle({ title, hint, right }: { title: string; hint?: string; right?: React.ReactNode }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", marginTop: 10 }}>
      <View style={{ flexShrink: 1 }}>
        <Text variant="title">{title}</Text>
        {hint && <Text variant="caption" color="tx2">{hint}</Text>}
      </View>
      {right}
    </View>
  );
}
