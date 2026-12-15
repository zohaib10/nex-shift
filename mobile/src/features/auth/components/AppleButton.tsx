import * as React from "react";
import { ActivityIndicator, View } from "react-native";
import * as AppleAuthentication from "expo-apple-authentication";
import { appleSignInAvailable } from "@/features/auth/utils/apple";
import { useTheme } from "@/theme/ThemeContext";

/**
 * Apple's own "Continue with Apple" button (Apple requires its native button).
 * Renders nothing where Sign in with Apple isn't available: Android, and iOS
 * devices that don't support it. White on the dark theme, black on light, per
 * Apple's guidelines. Same size as GoogleButton.
 */
export function AppleButton({ onPress, loading = false, disabled = false }: { onPress: () => void; loading?: boolean; disabled?: boolean }) {
  const { scheme } = useTheme();
  const [available, setAvailable] = React.useState(false);

  React.useEffect(() => {
    let live = true;
    void appleSignInAvailable().then((ok) => {
      if (live) setAvailable(ok);
    });
    return () => {
      live = false;
    };
  }, []);

  if (!available) return null;
  const dark = scheme === "dark";
  return (
    <View pointerEvents={disabled || loading ? "none" : "auto"} style={{ opacity: disabled ? 0.5 : 1 }}>
      <AppleAuthentication.AppleAuthenticationButton
        // The native button keeps its style after the first render, so remount when the theme changes.
        key={scheme}
        buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
        buttonStyle={dark ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
        cornerRadius={12}
        style={{ height: 46, width: "100%" }}
        onPress={onPress}
      />
      {loading ? (
        <View style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0, alignItems: "center", justifyContent: "center", borderRadius: 12, backgroundColor: dark ? "#FFFFFF" : "#000000" }}>
          <ActivityIndicator color={dark ? "#000000" : "#FFFFFF"} />
        </View>
      ) : null}
    </View>
  );
}
