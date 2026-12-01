import { ActivityIndicator, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useColors } from "@/theme/useColors";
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

/** A card for "nothing here yet". `icon` is a Feather icon name. */
export function EmptyState({ icon, title, hint }: { icon: React.ComponentProps<typeof Feather>["name"]; title: string; hint?: string }) {
  const c = useColors();
  return (
    <Card style={{ alignItems: "center", paddingVertical: 32, gap: 6 }}>
      <View style={{ width: 40, height: 40, borderRadius: 10, backgroundColor: c.accBg, alignItems: "center", justifyContent: "center", marginBottom: 6 }}>
        <Feather name={icon} size={18} color={c.acc} />
      </View>
      <Text variant="heading">{title}</Text>
      {hint && <Text variant="small" color="tx2" style={{ textAlign: "center", maxWidth: 280 }}>{hint}</Text>}
    </Card>
  );
}

/** A section title with an optional count and hint. */
export function SectionTitle({ title, hint, right }: { title: string; hint?: string; right?: React.ReactNode }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", marginTop: 4 }}>
      <View style={{ flexShrink: 1 }}>
        <Text variant="heading">{title}</Text>
        {hint && <Text variant="caption" color="tx2">{hint}</Text>}
      </View>
      {right}
    </View>
  );
}
