import * as React from "react";
import { Alert, Platform, View } from "react-native";
import { SignInError, useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/Button";
import { ErrorText } from "@/components/ui/States";
import { Text } from "@/components/ui/Text";
import { TextField } from "@/components/ui/TextField";
import { Card } from "@/components/ui/Card";
import { AppleButton } from "@/features/auth/components/AppleButton";
import { GoogleButton } from "@/features/auth/components/GoogleButton";

/**
 * "Confirm it's you" before deleting: sign in again with a method the account
 * has. Each starts a fresh session for the same account. Signing in with
 * Apple also gives the backend the token it needs to disconnect Apple.
 * It must come back as the same person: picking another Google or Apple
 * account switches the session, so that's refused and signed out rather than
 * carrying on as someone else. Mirrors web's ReauthPrompt.
 */
export function ConfirmIdentity({
  providers,
  email,
  appleOnly = false,
  onConfirmed,
}: {
  providers: string[];
  email: string;
  /** Apple must be used (its token is needed), whatever else is linked. */
  appleOnly?: boolean;
  onConfirmed: () => void;
}) {
  const { profile, signIn, signInWithGoogle, signInWithApple, signOut } = useAuth();
  // Who started this, fixed at first render: the profile changes if they sign in as someone else.
  const startedAs = React.useRef(profile?.id).current;
  const [password, setPassword] = React.useState("");
  const [busy, setBusy] = React.useState<"password" | "google" | "apple" | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const showPassword = !appleOnly && providers.includes("email");
  const showGoogle = !appleOnly && providers.includes("google");
  const showApple = providers.includes("apple") && Platform.OS === "ios";

  async function run(method: "password" | "google" | "apple") {
    setBusy(method);
    setError(null);
    try {
      const signedIn =
        method === "password" ? await signIn(email, password) : method === "google" ? await signInWithGoogle() : await signInWithApple();
      if (!signedIn) return; // cancelled
      if (startedAs && signedIn.id !== startedAs) {
        Alert.alert(
          "That's a different account",
          "You confirmed with another account, so nothing was changed and you've been signed out. Sign in again with the account you started from."
        );
        await signOut({ local: true });
        return;
      }
      setPassword("");
      onConfirmed();
    } catch (e) {
      setError(e instanceof SignInError ? e.message : "Couldn't confirm it's you. Try again.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card style={{ gap: 12 }}>
      <View>
        <Text weight="600">Confirm it&apos;s you</Text>
        <Text variant="small" color="tx2" style={{ marginTop: 2 }}>
          {appleOnly
            ? "Sign in with Apple again so NexShift can be disconnected from your Apple ID."
            : "For your security, sign in again before continuing."}
        </Text>
      </View>
      {showPassword && (
        <View style={{ gap: 8 }}>
          <TextField
            value={password}
            onChangeText={(v) => { setPassword(v); setError(null); }}
            placeholder="Your password"
            secureTextEntry
            autoComplete="password"
            textContentType="password"
            editable={!busy}
          />
          <Button label="Confirm" onPress={() => run("password")} loading={busy === "password"} disabled={!password || !!busy} />
        </View>
      )}
      {showApple && <AppleButton onPress={() => run("apple")} loading={busy === "apple"} disabled={!!busy} />}
      {showGoogle && <GoogleButton onPress={() => run("google")} loading={busy === "google"} disabled={!!busy} />}
      {!showPassword && !showGoogle && !showApple && (
        <Text variant="small" color="tx2">
          This account signs in with Apple, which works on iPhone. Delete it from the NexShift iPhone app.
        </Text>
      )}
      <ErrorText message={error} />
    </Card>
  );
}
