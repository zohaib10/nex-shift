import { View, type ViewProps } from "react-native";
import { useColors } from "@/theme/useColors";

/** A surface with the standard border and corners. */
export function Card({ style, padded = true, ...rest }: ViewProps & { padded?: boolean }) {
  const c = useColors();
  return (
    <View
      {...rest}
      style={[{ backgroundColor: c.surf, borderColor: c.brd, borderWidth: 1, borderRadius: 14, overflow: "hidden" }, padded && { padding: 14 }, style]}
    />
  );
}
