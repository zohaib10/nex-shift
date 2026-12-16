import { View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useAuth } from "@/context/AuthContext";
import { Field } from "@/components/ui/Field";
import { Screen } from "@/components/ui/Screen";
import { Text } from "@/components/ui/Text";
import { useColors } from "@/theme/useColors";
import { ProfileAvatar } from "./ProfileAvatar";

/**
 * Me → Personal information: name, email and phone as given at sign-up.
 * Read-only for now: the API has no endpoint to change them yet.
 */
export function PersonalInfoView() {
  const c = useColors();
  const { profile } = useAuth();
  const value = (text: string | null | undefined, locked = false) => (
    <View style={{ minHeight: 46, flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: c.surf, borderColor: c.brd2, borderWidth: 1, borderRadius: 11, paddingHorizontal: 13 }}>
      <Text color={text ? "tx" : "tx3"} style={{ flex: 1 }} numberOfLines={1}>{text || "Not provided"}</Text>
      {locked && <Feather name="lock" size={15} color={c.tx3} accessibilityLabel="Can't be changed" />}
    </View>
  );

  return (
    <Screen>
      <View style={{ alignItems: "center", paddingVertical: 8 }}>
        <ProfileAvatar size={80} />
      </View>
      <Field label="First name">{value(profile?.firstName)}</Field>
      <Field label="Last name">{value(profile?.lastName)}</Field>
      <Field label="Email address">{value(profile?.email, true)}</Field>
      <Field label="Phone number">{value(profile?.phoneNumber)}</Field>
      <Text variant="caption" color="tx3">Changing these details isn&apos;t available yet.</Text>
    </Screen>
  );
}
