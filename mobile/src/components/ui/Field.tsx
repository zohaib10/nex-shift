import type * as React from "react";
import { View } from "react-native";
import { Text } from "./Text";

/** A label above a control, with an optional hint below; `error` replaces the hint in red. `required` adds a red asterisk. */
export function Field({
  label,
  hint,
  error,
  required = false,
  children,
}: {
  label: string;
  hint?: string | null;
  error?: string | null;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <View style={{ gap: 6 }}>
      <Text variant="small" color="tx2" weight="500">
        {label}
        {required ? <Text variant="small" color="red"> *</Text> : null}
      </Text>
      {children}
      {error ? <Text variant="caption" color="red">{error}</Text> : hint ? <Text variant="caption" color="tx3">{hint}</Text> : null}
    </View>
  );
}
