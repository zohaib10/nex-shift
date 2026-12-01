import * as React from "react";
import { useColorScheme } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

/** What the person picked. "system" follows the phone. */
export type ThemeMode = "light" | "dark" | "system";
export type Scheme = "light" | "dark";

interface ThemeValue {
  mode: ThemeMode;
  /** The scheme in effect. */
  scheme: Scheme;
  setMode: (m: ThemeMode) => void;
  /** Flip between light and dark, like the web's sun / moon button. */
  toggle: () => void;
  /** False until the saved choice is read, so the first frame isn't the wrong theme. */
  ready: boolean;
}

const ThemeContext = React.createContext<ThemeValue | null>(null);
const KEY = "nexshift.theme";
/** The web app defaults to dark too (next-themes defaultTheme="dark"). */
const DEFAULT_MODE: ThemeMode = "dark";

/** Light or dark, chosen in the app and remembered on the device. */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const system = useColorScheme() === "light" ? "light" : "dark";
  const [mode, setModeState] = React.useState<ThemeMode>(DEFAULT_MODE);
  const [ready, setReady] = React.useState(false);

  React.useEffect(() => {
    void AsyncStorage.getItem(KEY)
      .then((v) => {
        if (v === "light" || v === "dark" || v === "system") setModeState(v);
      })
      .finally(() => setReady(true));
  }, []);

  const setMode = React.useCallback((m: ThemeMode) => {
    setModeState(m);
    void AsyncStorage.setItem(KEY, m);
  }, []);

  const scheme: Scheme = mode === "system" ? system : mode;
  const toggle = React.useCallback(() => setMode(scheme === "dark" ? "light" : "dark"), [scheme, setMode]);

  return <ThemeContext.Provider value={{ mode, scheme, setMode, toggle, ready }}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeValue {
  const ctx = React.useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used inside ThemeProvider");
  return ctx;
}
