import * as React from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { SignInError, useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ErrorText } from "@/components/ui/States";
import { Text } from "@/components/ui/Text";
import { TextField } from "@/components/ui/TextField";
import { useResendVerification } from "../hooks/useResendVerification";
import { AuthScreen } from "./AuthScreen";

const RESEND_COOLDOWN_S = 60;

/**
 * Enter the 6-digit code from the sign-up email. A right code signs them in
 * (AuthContext.verifyEmail), and the app moves on by itself. Mirrors web's
 * VerifyEmailForm: `send=1` asks for a fresh code on arrival.
 */
export function VerifyEmailScreen() {
  const { email = "", send } = useLocalSearchParams<{ email?: string; send?: string }>();
  const { verifyEmail } = useAuth();
  const resend = useResendVerification();
  const [code, setCode] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [cooldown, setCooldown] = React.useState(send === "1" ? 0 : RESEND_COOLDOWN_S);

  const sendCode = React.useCallback(() => {
    if (!email) return;
    setError(null);
    resend.mutate(
      { email },
      {
        onSuccess: () => {
          setNotice(`We sent a new code to ${email}.`);
          setCooldown(RESEND_COOLDOWN_S);
        },
        onError: () => setError("We couldn't send a code. Try again in a minute."),
      }
    );
    // `resend` changes identity each render; the mutate function is what matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [email, resend.mutate]);

  const sentOnLoad = React.useRef(false);
  React.useEffect(() => {
    if (send === "1" && !sentOnLoad.current) {
      sentOnLoad.current = true;
      sendCode();
    }
  }, [send, sendCode]);

  React.useEffect(() => {
    if (cooldown <= 0) return;
    const t = setInterval(() => setCooldown((s) => s - 1), 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  async function submit() {
    setError(null);
    setNotice(null);
    if (!/^\d{6}$/.test(code)) {
      setError("Enter the 6-digit code from the email.");
      return;
    }
    setBusy(true);
    try {
      await verifyEmail(email, code);
      // Signed in: the root layout swaps to the app.
    } catch (e) {
      if (e instanceof SignInError && e.detail.verifiedButSignedOut) {
        router.replace({ pathname: "/login", params: { verified: "1", email } });
        return;
      }
      setError(e instanceof SignInError ? e.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthScreen title="Check your email" subtitle={email ? `We sent a 6-digit code to ${email}.` : "We sent you a 6-digit code."}>
      <TextField
        value={code}
        onChangeText={(v) => { setCode(v.replace(/\D/g, "").slice(0, 6)); setError(null); }}
        placeholder="000000"
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        maxLength={6}
        returnKeyType="go"
        onSubmitEditing={submit}
        style={{ textAlign: "center", fontSize: 24, letterSpacing: 10 }}
      />
      <ErrorText message={error} />
      {notice && (
        <Card>
          <Text variant="small">{notice}</Text>
        </Card>
      )}
      <Button label="Verify and continue" onPress={submit} loading={busy} disabled={code.length !== 6} />
      <View style={{ alignItems: "center" }}>
        <Button
          size="sm"
          variant="ghost"
          label={cooldown > 0 ? `Resend code in ${cooldown}s` : "Resend code"}
          onPress={sendCode}
          loading={resend.isPending}
          disabled={cooldown > 0 || !email}
        />
      </View>
    </AuthScreen>
  );
}
