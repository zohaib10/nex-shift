import type * as React from "react";
import { View } from "react-native";
import { Card } from "@/components/ui/Card";
import { Text } from "@/components/ui/Text";
import { useColors } from "@/theme/useColors";

/** A titled card in the day: Working, Open shifts, Available. */
export function DaySection({ title, count, empty, children }: { title: string; count: number; empty?: string; children: React.ReactNode }) {
  const c = useColors();
  return (
    <Card padded={false}>
      <View style={{ paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: c.brd }}>
        <Text variant="eyebrow" color="tx3">{title} · {count}</Text>
      </View>
      {count === 0 && empty ? <Text variant="small" color="tx3" style={{ padding: 14 }}>{empty}</Text> : children}
    </Card>
  );
}
