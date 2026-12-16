import * as React from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { ErrorText } from "@/components/ui/States";
import { TextField } from "@/components/ui/TextField";
import { useForgotPassword } from "../hooks/useForgotPassword";
import { useResetPasswordWithCode } from "../hooks/useResetPasswordWithCode";
import { AuthScreen } from "./AuthScreen";
import { PasswordField } from "./PasswordField";
import { PasswordStrength } from "./PasswordStrength";

const RESEND_COOLDOWN_S = 60;

/**
 * The 6-digit code from the reset email and a new password. On success it
 * signs in with the new password, so they land in the app. The same email's
 * link does this on the web instead.
 */
export function ResetPasswordScreen() {
  const { email = "" } = useLocalSearchParams<{ email?: string }>();
  const { signIn } = useAuth();
  const reset = useResetPasswordWithCode();
  const resend = useForgotPassword();
  const [code, setCode] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [errors, setErrors] = React.useState<{ code?: string; password?: string; confirm?: string }>({});
  const [error, setError] = React.useState<string | null>(null);
  const [signingIn, setSigningIn] = React.useState(false);
  const [cooldown, setCooldown] = React.useState(RESEND_COOLDOWN_S);

  React.useEffect(() => {
    if (cooldown <= 0) return;
    const t = setInterval(() => setCooldown((s) => s - 1), 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  function submit() {
    const found: typeof errors = {};
    if (!/^\d{6}$/.test(code)) found.code = "Enter the 6-digit code from the email";
    if (password.length < 8) found.password = "Password must be at least 8 characters";
    else if (confirm !== password) found.confirm = "The passwords don't match";
    setErrors(found);
    setError(null);
    if (Object.keys(found).length || reset.isPending || signingIn) return;

    reset.mutate(
      { email, code, newPassword: password },
      {
        onSuccess: async () => {
          setSigningIn(true);
          try {
            await signIn(email, password);
            // Signed in: the root layout swaps to the app.
          } catch {
            // The password is changed either way; let them sign in themselves.
            router.replace({ pathname: "/login", params: { email } });
          } finally {
            setSigningIn(false);
          }
        },
        onError: (err) => {
          const msg = err.response?.data?.message;
          setError(!err.response ? "Can't reach the server. Check your connection." : (Array.isArray(msg) ? msg[0] : msg) || "Couldn't reset your password. Try again.");
        },
      }
    );
  }

  function sendNewCode() {
    if (!email || cooldown > 0) return;
    resend.mutate({ email }, { onSuccess: () => { setCooldown(RESEND_COOLDOWN_S); setCode(""); setError(null); } });
  }

  return (
    <AuthScreen title="Choose a new password" subtitle={`Enter the code we emailed to ${email || "you"} and a new password.`}>
      <Field label="Code" error={errors.code}>
        <TextField
          value={code}
          onChangeText={(v) => { setCode(v.replace(/\D/g, "").slice(0, 6)); setErrors((p) => ({ ...p, code: undefined })); }}
          placeholder="000000"
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          autoComplete="one-time-code"
          maxLength={6}
          style={{ textAlign: "center", fontSize: 24, letterSpacing: 10 }}
        />
      </Field>
      <Field label="New password" error={errors.password}>
        <PasswordField
          value={password}
          onChangeText={(v) => { setPassword(v); setErrors((p) => ({ ...p, password: undefined })); }}
          placeholder="Min. 8 characters"
          autoComplete="new-password"
          textContentType="newPassword"
        />
        <PasswordStrength password={password} />
      </Field>
      <Field label="Confirm new password" error={errors.confirm}>
        <PasswordField
          value={confirm}
          onChangeText={(v) => { setConfirm(v); setErrors((p) => ({ ...p, confirm: undefined })); }}
          placeholder="Type it again"
          autoComplete="new-password"
          textContentType="newPassword"
          returnKeyType="go"
          onSubmitEditing={submit}
        />
      </Field>
      <ErrorText message={error} />
      <Button label="Reset password" onPress={submit} loading={reset.isPending || signingIn} />
      <View style={{ alignItems: "center" }}>
        <Button
          size="sm"
          variant="ghost"
          label={cooldown > 0 ? `Send a new code in ${cooldown}s` : "Send a new code"}
          onPress={sendNewCode}
          loading={resend.isPending}
          disabled={cooldown > 0 || !email}
        />
      </View>
    </AuthScreen>
  );
}
