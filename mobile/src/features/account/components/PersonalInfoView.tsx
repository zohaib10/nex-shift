import * as React from "react";
import { View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Screen } from "@/components/ui/Screen";
import { ErrorText } from "@/components/ui/States";
import { Text } from "@/components/ui/Text";
import { TextField } from "@/components/ui/TextField";
import { apiErrorMessage } from "@/lib/api";
import { useColors } from "@/theme/useColors";
import { formatPhoneDisplay, formatPhoneInput, isValidPhone } from "@/features/auth/utils/phone";
import { useUpdateProfile } from "../hooks/useProfile";
import { ProfileAvatar } from "./ProfileAvatar";

type Errors = { firstName?: string; lastName?: string; phone?: string };

/**
 * Me → Personal information: your name and phone, saved with PATCH /auth/me
 * (the phone stored as +15551234567). The email is shown, not edited. Same
 * rules as the web's Settings → Personal information.
 */
export function PersonalInfoView() {
  const c = useColors();
  const { profile } = useAuth();
  const update = useUpdateProfile();
  const [firstName, setFirstName] = React.useState(profile?.firstName ?? "");
  const [lastName, setLastName] = React.useState(profile?.lastName ?? "");
  const [phone, setPhone] = React.useState(formatPhoneDisplay(profile?.phoneNumber) ?? "");
  const [errors, setErrors] = React.useState<Errors>({});
  const [saved, setSaved] = React.useState(false);

  const edit = (set: (v: string) => void, field: keyof Errors) => (v: string) => {
    set(v);
    setSaved(false);
    setErrors((p) => ({ ...p, [field]: undefined }));
  };

  function save() {
    const found: Errors = {};
    if (!firstName.trim()) found.firstName = "Please enter your first name";
    if (!lastName.trim()) found.lastName = "Please enter your last name";
    if (phone.trim() && !isValidPhone(phone)) found.phone = "Please enter a valid US phone number";
    setErrors(found);
    setSaved(false);
    if (Object.keys(found).length || update.isPending) return;
    update.mutate({ firstName: firstName.trim(), lastName: lastName.trim(), phoneNumber: phone.trim() }, { onSuccess: () => setSaved(true) });
  }

  return (
    <Screen automaticallyAdjustKeyboardInsets>
      <View style={{ alignItems: "center", paddingVertical: 8 }}>
        <ProfileAvatar size={80} />
      </View>
      <Field label="First name" error={errors.firstName}>
        <TextField value={firstName} onChangeText={edit(setFirstName, "firstName")} autoComplete="given-name" textContentType="givenName" />
      </Field>
      <Field label="Last name" error={errors.lastName}>
        <TextField value={lastName} onChangeText={edit(setLastName, "lastName")} autoComplete="family-name" textContentType="familyName" />
      </Field>
      <Field label="Email address">
        <View style={{ minHeight: 46, flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: c.surf, borderColor: c.brd2, borderWidth: 1, borderRadius: 11, paddingHorizontal: 13 }}>
          <Text color="tx2" style={{ flex: 1 }} numberOfLines={1}>{profile?.email}</Text>
          <Feather name="lock" size={15} color={c.tx3} accessibilityLabel="Can't be changed" />
        </View>
      </Field>
      <Field label="Phone number" error={errors.phone}>
        <TextField
          value={phone}
          onChangeText={(v) => edit(setPhone, "phone")(formatPhoneInput(v))}
          placeholder="(555) 000-0000"
          keyboardType="phone-pad"
          autoComplete="tel-national"
          textContentType="telephoneNumber"
        />
      </Field>
      <ErrorText message={update.error ? apiErrorMessage(update.error, "Couldn't save your details. Try again.") : null} />
      <Button label={saved ? "Saved" : "Save changes"} icon={saved ? "check" : undefined} onPress={save} loading={update.isPending} />
    </Screen>
  );
}
