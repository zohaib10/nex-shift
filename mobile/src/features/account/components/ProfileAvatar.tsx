import { View } from "react-native";
import { useAuth } from "@/context/AuthContext";
import { Text } from "@/components/ui/Text";
import { useColors } from "@/theme/useColors";

/** The signed-in person's initials in a teal circle (there are no profile pictures). */
export function ProfileAvatar({ size = 46 }: { size?: number }) {
  const c = useColors();
  const { profile } = useAuth();
  const initials = [profile?.firstName, profile?.lastName].map((p) => p?.trim()[0] ?? "").join("").toUpperCase();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c.accBg, alignItems: "center", justifyContent: "center" }}>
      <Text variant={size > 60 ? "display" : "heading"} color="acc">{initials || "?"}</Text>
    </View>
  );
}
