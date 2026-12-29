import { useCallback, useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

export const DISMISSED_TIPS_KEY = "nexshift.niaDismissedTips";
const MAX = 100;

/**
 * Suggestions the person waved away, on this phone (web: useDismissedTips).
 * Keys carry their data ("open_shifts:3"), so a dismissed one comes back
 * only when things change. Cleared on sign-out (AuthContext).
 */
export function useDismissedTips() {
  const [dismissed, setDismissed] = useState<string[]>([]);
  useEffect(() => {
    void AsyncStorage.getItem(DISMISSED_TIPS_KEY).then((v) => {
      try {
        if (v) setDismissed(JSON.parse(v) as string[]);
      } catch {}
    });
  }, []);
  const dismiss = useCallback((key: string) => {
    setDismissed((d) => {
      const next = [...d.filter((k) => k !== key), key].slice(-MAX);
      void AsyncStorage.setItem(DISMISSED_TIPS_KEY, JSON.stringify(next));
      return next;
    });
  }, []);
  return { isDismissed: (key: string) => dismissed.includes(key), dismiss };
}
