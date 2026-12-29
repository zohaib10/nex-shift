import * as React from "react";
import { View } from "react-native";
import { useColors } from "@/theme/useColors";
import { Card } from "./Card";

/** A rounded group of `MenuRow`s with dividers between them. Falsy children (rows a role can't see) are skipped; an empty group renders nothing. */
export function MenuCard({ children }: { children: React.ReactNode }) {
  const c = useColors();
  const rows = React.Children.toArray(children).filter(Boolean);
  if (rows.length === 0) return null;
  return (
    <Card padded={false}>
      {rows.map((row, i) => (
        <View key={i} style={i ? { borderTopWidth: 1, borderTopColor: c.divider } : undefined}>
          {row}
        </View>
      ))}
    </Card>
  );
}
