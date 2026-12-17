import * as React from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { SignInError, useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { ErrorText } from "@/components/ui/States";
import { Text } from "@/components/ui/Text";
import { TextField } from "@/components/ui/TextField";
import { useSignup } from "../hooks/useSignup";
import type { SignupPayload } from "../types";
import { AppleButton } from "./AppleButton";
import { AuthScreen } from "./AuthScreen";
import { GoogleButton } from "./GoogleButton";
import { OrDivider } from "./OrDivider";
import { PasswordField } from "./PasswordField";
import { PasswordStrength } from "./PasswordStrength";
import { formatPhoneInput, isValidPhone, toE164 } from "../utils/phone";

const EMPTY: SignupPayload = { firstName: "", lastName: "", email: "", phoneNumber: "", password: "" };
type Errors = Partial<Record<keyof SignupPayload, string>>;

/** Same checks as web's SignupForm. */
function validate(v: SignupPayload): Errors {
  const e: Errors = {};
  if (!v.firstName.trim()) e.firstName = "Please enter your first name";
  if (!v.lastName.trim()) e.lastName = "Please enter your last name";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email.trim())) e.email = "Please enter a valid email";
  if (!v.phoneNumber.trim()) e.phoneNumber = "Please enter your phone number";
  else if (!isValidPhone(v.phoneNumber)) e.phoneNumber = "Please enter a valid US phone number";
  if (v.password.length < 8) e.password = "Password must be at least 8 characters";
  return e;
}

/**
 * Create an account with email, as on the web: the backend emails a 6-digit
 * code and the next screen asks for it. Google and Apple also create the
 * account on first sign-in.
 */
export function SignupScreen() {
  const { signInWithGoogle, signInWithApple } = useAuth();
  const signup = useSignup();
  const [values, setValues] = React.useState<SignupPayload>(EMPTY);
  const [errors, setErrors] = React.useState<Errors>({});
  const [error, setError] = React.useState<string | null>(null);
  const [providerBusy, setProviderBusy] = React.useState<"google" | "apple" | null>(null);

  const set = (field: keyof SignupPayload) => (v: string) => {
    setValues((prev) => ({ ...prev, [field]: v }));
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
    setError(null);
  };

  function submit() {
    const found = validate(values);
    setErrors(found);
    if (Object.keys(found).length || signup.isPending) return;
    const payload = { ...values, firstName: values.firstName.trim(), lastName: values.lastName.trim(), email: values.email.trim(), phoneNumber: toE164(values.phoneNumber) };
    signup.mutate(payload, {
      onSuccess: (res) =>
        // If the code email didn't go out, the next screen asks for a fresh one.
        router.push({ pathname: "/verify-email", params: { email: res.email, ...(res.verificationEmailSent === false ? { send: "1" } : {}) } }),
      onError: (err) => {
        const msg: unknown = err.response?.data?.message;
        setError(!err.response ? "Can't reach the server. Check your connection." : typeof msg === "string" ? msg : Array.isArray(msg) ? String(msg[0]) : "Couldn't create your account. Try again.");
      },
    });
  }

  async function withProvider(provider: "google" | "apple") {
    setProviderBusy(provider);
    setError(null);
    try {
      await (provider === "google" ? signInWithGoogle() : signInWithApple());
    } catch (e) {
      setError(e instanceof SignInError ? e.message : "Couldn't sign you up. Try again.");
    } finally {
      setProviderBusy(null);
    }
  }

  const busy = signup.isPending || !!providerBusy;
  return (
    <AuthScreen title="Create your account" subtitle="Get your team scheduled in minutes.">
      <View style={{ flexDirection: "row", gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Field label="First name" error={errors.firstName}>
            <TextField value={values.firstName} onChangeText={set("firstName")} placeholder="Jane" autoComplete="given-name" textContentType="givenName" />
          </Field>
        </View>
        <View style={{ flex: 1 }}>
          <Field label="Last name" error={errors.lastName}>
            <TextField value={values.lastName} onChangeText={set("lastName")} placeholder="Smith" autoComplete="family-name" textContentType="familyName" />
          </Field>
        </View>
      </View>
      <Field label="Email address" error={errors.email}>
        <TextField
          value={values.email}
          onChangeText={set("email")}
          placeholder="jane@clinic.com"
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
        />
      </Field>
      <Field label="Phone number" error={errors.phoneNumber}>
        <TextField value={values.phoneNumber} onChangeText={(v) => set("phoneNumber")(formatPhoneInput(v))} placeholder="(555) 000-0000" keyboardType="phone-pad" autoComplete="tel-national" textContentType="telephoneNumber" />
      </Field>
      <Field label="Password" error={errors.password}>
        <PasswordField value={values.password} onChangeText={set("password")} placeholder="Min. 8 characters" autoComplete="new-password" textContentType="newPassword" returnKeyType="go" onSubmitEditing={submit} />
        <PasswordStrength password={values.password} />
      </Field>

      <ErrorText message={error} />
      <Button label="Create account" onPress={submit} loading={signup.isPending} disabled={!!providerBusy} />
      <OrDivider label="or sign up with" />
      <AppleButton onPress={() => withProvider("apple")} loading={providerBusy === "apple"} disabled={busy && providerBusy !== "apple"} />
      <GoogleButton onPress={() => withProvider("google")} loading={providerBusy === "google"} disabled={busy && providerBusy !== "google"} />

      <Text variant="small" color="tx2" style={{ textAlign: "center", marginTop: 4 }}>
        Already have an account?{" "}
        <Text variant="small" color="acc" weight="500" onPress={() => (router.canGoBack() ? router.back() : router.replace("/login"))}>
          Sign in
        </Text>
      </Text>
    </AuthScreen>
  );
}
