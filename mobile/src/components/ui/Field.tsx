import type * as React from "react";
import { View } from "react-native";
import { Text } from "./Text";

/** A label above a control, with an optional hint below. */
export function Field({ label, hint, children }: { label: string; hint?: string | null; children: React.ReactNode }) {
  return (
    <View style={{ gap: 6 }}>
      <Text variant="small" color="tx2" weight="500">{label}</Text>
      {children}
      {hint ? <Text variant="caption" color="tx3">{hint}</Text> : null}
    </View>
  );
}
