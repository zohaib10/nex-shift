import * as React from "react";
import { router, useLocalSearchParams } from "expo-router";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { TextField } from "@/components/ui/TextField";
import { useForgotPassword } from "../hooks/useForgotPassword";
import { AuthScreen } from "./AuthScreen";

/**
 * Ask for a password reset. The email has a 6-digit code for the app (the
 * next screen) and a link for the web. The backend always answers success,
 * so nobody can probe which emails have accounts.
 */
export function ForgotPasswordScreen() {
  const params = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = React.useState(params.email ?? "");
  const [error, setError] = React.useState<string | null>(null);
  const forgot = useForgotPassword();

  function submit() {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Please enter a valid email");
      return;
    }
    setError(null);
    forgot.mutate(
      { email: email.trim() },
      {
        onSuccess: () => router.replace({ pathname: "/reset-password", params: { email: email.trim() } }),
        onError: (err) => setError(!err.response ? "Can't reach the server. Check your connection." : "Something went wrong. Try again."),
      }
    );
  }

  return (
    <AuthScreen title="Reset your password" subtitle="We'll email you a code to choose a new one.">
      <Field label="Email address" error={error}>
        <TextField
          value={email}
          onChangeText={(v) => { setEmail(v); setError(null); }}
          placeholder="jane@clinic.com"
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
          returnKeyType="send"
          onSubmitEditing={submit}
        />
      </Field>
      <Button label="Send reset code" onPress={submit} loading={forgot.isPending} />
    </AuthScreen>
  );
}
