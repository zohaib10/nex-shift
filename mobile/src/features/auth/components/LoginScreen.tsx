import * as React from "react";
import { KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { SignInError, useAuth } from "@/context/AuthContext";
import { WEB_URL } from "@/lib/env";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { ErrorText } from "@/components/ui/States";
import { Text } from "@/components/ui/Text";
import { TextField } from "@/components/ui/TextField";
import { useColors } from "@/theme/useColors";
import { NexShiftLogo } from "@/components/NexShiftLogo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { AppleButton } from "./AppleButton";
import { GoogleButton } from "./GoogleButton";
import { OrDivider } from "./OrDivider";

/** Email and password, Google, or (on iOS) Apple sign-in. Email sign-up and password resets happen on the web. */
export function LoginScreen() {
  const c = useColors();
  const { signIn, signInWithGoogle, signInWithApple } = useAuth();
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [showPw, setShowPw] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  /** Which provider's sign-in is running, if any. */
  const [providerBusy, setProviderBusy] = React.useState<"google" | "apple" | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  async function submit() {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || !password) {
      setError("Enter your email and password.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await signIn(email, password);
    } catch (e) {
      setError(e instanceof SignInError ? e.message : "Couldn't sign you in. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function withProvider(provider: "google" | "apple") {
    setProviderBusy(provider);
    setError(null);
    try {
      await (provider === "google" ? signInWithGoogle() : signInWithApple());
    } catch (e) {
      setError(e instanceof SignInError ? e.message : "Couldn't sign you in. Try again.");
    } finally {
      setProviderBusy(null);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "center", padding: 24, gap: 18 }} keyboardShouldPersistTaps="handled">
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
            <NexShiftLogo size="lg" />
            <ThemeToggle />
          </View>
          <View>
            <Text variant="display">Welcome back</Text>
            <Text color="tx2" style={{ marginTop: 4 }}>Sign in to see your shifts.</Text>
          </View>

          <Field label="Email address">
            <TextField
              value={email}
              onChangeText={(v) => { setEmail(v); setError(null); }}
              placeholder="jane@clinic.com"
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              textContentType="emailAddress"
              returnKeyType="next"
            />
          </Field>
          <Field label="Password">
            <View>
              <TextField
                value={password}
                onChangeText={(v) => { setPassword(v); setError(null); }}
                placeholder="Your password"
                secureTextEntry={!showPw}
                autoComplete="password"
                textContentType="password"
                returnKeyType="go"
                onSubmitEditing={submit}
                style={{ paddingRight: 46 }}
              />
              <Pressable
                onPress={() => setShowPw(!showPw)}
                accessibilityLabel={showPw ? "Hide password" : "Show password"}
                hitSlop={8}
                style={{ position: "absolute", right: 12, top: 0, bottom: 0, justifyContent: "center" }}
              >
                <Feather name={showPw ? "eye-off" : "eye"} size={17} color={c.tx3} />
              </Pressable>
            </View>
          </Field>

          <ErrorText message={error} />
          <Button label="Sign in" onPress={submit} loading={busy} disabled={!!providerBusy} />
          <OrDivider label="or continue with" />
          <AppleButton onPress={() => withProvider("apple")} loading={providerBusy === "apple"} disabled={busy || providerBusy === "google"} />
          <GoogleButton onPress={() => withProvider("google")} loading={providerBusy === "google"} disabled={busy || providerBusy === "apple"} />

          <View style={{ alignItems: "center", gap: 12, marginTop: 4 }}>
            <Pressable onPress={() => Linking.openURL(`${WEB_URL}/forgot-password`)}>
              <Text variant="small" color="acc" weight="500">Forgot your password?</Text>
            </Pressable>
            <Text variant="small" color="tx2" style={{ textAlign: "center" }}>
              New here? Continue with {Platform.OS === "ios" ? "Apple or Google" : "Google"} to create your account, or{" "}
              <Text variant="small" color="acc" weight="500" onPress={() => Linking.openURL(`${WEB_URL}/signup`)}>sign up with email on the web</Text>
              .
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
