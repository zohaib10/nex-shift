import * as React from "react";
import { Alert } from "react-native";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Sheet } from "@/components/ui/Sheet";
import { ErrorText } from "@/components/ui/States";
import { Text } from "@/components/ui/Text";
import { TextField } from "@/components/ui/TextField";
import { PasswordField } from "@/features/auth/components/PasswordField";
import { PasswordStrength } from "@/features/auth/components/PasswordStrength";
import { useForgotPassword } from "@/features/auth/hooks/useForgotPassword";
import { useResetPasswordWithCode } from "@/features/auth/hooks/useResetPasswordWithCode";

const message = (err: { response?: { data?: { message?: string | string[] } } } | null, fallback: string) => {
  if (!err) return null;
  if (!err.response) return "Can't reach the server. Check your connection.";
  const m = err.response.data?.message;
  return (Array.isArray(m) ? m[0] : m) || fallback;
};

/**
 * Account and security → Change password, for email-and-password accounts.
 * The same two steps as "Forgot password" (a 6-digit code emailed to them,
 * then the new password), so it proves they still have the inbox. They stay
 * signed in. Mount it only while open.
 */
export function ChangePasswordSheet({ onClose }: { onClose: () => void }) {
  const { profile } = useAuth();
  const email = profile?.email ?? "";
  const send = useForgotPassword();
  const reset = useResetPasswordWithCode();
  const [sent, setSent] = React.useState(false);
  const [code, setCode] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [errors, setErrors] = React.useState<{ code?: string; password?: string; confirm?: string }>({});
  const busy = send.isPending || reset.isPending;
  const close = () => !busy && onClose();

  function sendCode() {
    if (!email || send.isPending) return;
    send.mutate({ email }, { onSuccess: () => { setSent(true); setCode(""); } });
  }

  function submit() {
    const found: typeof errors = {};
    if (!/^\d{6}$/.test(code)) found.code = "Enter the 6-digit code from the email";
    if (password.length < 8) found.password = "Password must be at least 8 characters";
    else if (confirm !== password) found.confirm = "The passwords don't match";
    setErrors(found);
    if (Object.keys(found).length || reset.isPending) return;
    reset.mutate(
      { email, code, newPassword: password },
      {
        onSuccess: () => {
          onClose();
          Alert.alert("Password changed", "Use your new password next time you sign in.");
        },
      }
    );
  }

  return (
    <Sheet
      visible
      onClose={close}
      title="Change password"
      footer={
        sent ? (
          <Button label="Change password" onPress={submit} loading={reset.isPending} />
        ) : (
          <Button label="Email me a code" onPress={sendCode} loading={send.isPending} />
        )
      }
    >
      {!sent ? (
        <>
          <Text color="tx2">We&apos;ll email a 6-digit code to <Text weight="600">{email}</Text>. Enter it with your new password to change it.</Text>
          <ErrorText message={message(send.error, "Couldn't send the code. Try again.")} />
        </>
      ) : (
        <>
          <Text color="tx2">Enter the code we emailed to {email} and your new password. The code works for 15 minutes.</Text>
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
          <ErrorText message={message(reset.error, "Couldn't change your password. Try again.")} />
          <Button size="sm" variant="ghost" label="Send a new code" onPress={sendCode} disabled={busy} style={{ alignSelf: "center" }} />
        </>
      )}
    </Sheet>
  );
}
