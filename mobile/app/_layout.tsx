import * as React from "react";
import { AppState } from "react-native";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as SplashScreen from "expo-splash-screen";
import { useFonts } from "expo-font";
import { DarkTheme, DefaultTheme, ThemeProvider as NavigationTheme } from "expo-router/react-navigation";
import { QueryClient, QueryClientProvider, focusManager } from "@tanstack/react-query";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import { DARK, LIGHT } from "@/theme/colors";
import { FONT_FILES, fontFor } from "@/theme/fonts";
import { ThemeProvider, useTheme } from "@/theme/ThemeContext";

void SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 30_000 } },
});

// Refetch when the app comes back to the foreground, as a browser tab does on focus.
AppState.addEventListener("change", (s) => focusManager.setFocused(s === "active"));

export default function RootLayout() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <Navigation />
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

/** Signed out: the login screen. Signed in: the tabs. Waits on the splash for fonts, theme and session. */
function Navigation() {
  const { profile, loading } = useAuth();
  const { scheme, ready: themeReady } = useTheme();
  const [fontsLoaded, fontError] = useFonts(FONT_FILES);
  const ready = !loading && themeReady && (fontsLoaded || !!fontError);
  const c = scheme === "dark" ? DARK : LIGHT;
  const base = scheme === "dark" ? DarkTheme : DefaultTheme;

  React.useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);
  if (!ready) return null;

  return (
    <NavigationTheme
      value={{
        ...base,
        colors: { ...base.colors, primary: c.acc, background: c.bg, card: c.surf, text: c.tx, border: c.brd, notification: c.amber },
        fonts: {
          regular: { fontFamily: fontFor("400"), fontWeight: "normal" },
          medium: { fontFamily: fontFor("500"), fontWeight: "normal" },
          bold: { fontFamily: fontFor("600"), fontWeight: "normal" },
          heavy: { fontFamily: fontFor("700"), fontWeight: "normal" },
        },
      }}
    >
      <StatusBar style={scheme === "dark" ? "light" : "dark"} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}>
        <Stack.Protected guard={!!profile}>
          <Stack.Screen name="(app)" />
        </Stack.Protected>
        <Stack.Protected guard={!profile}>
          <Stack.Screen name="login" />
        </Stack.Protected>
      </Stack>
    </NavigationTheme>
  );
}
