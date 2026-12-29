import { useCallback, useState } from "react";

export const DISMISSED_TIPS_KEY = "nia_dismissed_tips";
const MAX = 100;

const read = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(DISMISSED_TIPS_KEY) || "[]") as string[];
  } catch {
    return [];
  }
};

/**
 * Suggestions the person waved away, on this browser. Keys carry their data
 * ("open_shifts:3"), so a dismissed one comes back only when things change.
 * Cleared on sign-out (GlobalAuthListener). Not a preference: just to avoid
 * repeating the same bubble.
 */
export function useDismissedTips() {
  const [dismissed, setDismissed] = useState<string[]>(() => (typeof window === "undefined" ? [] : read()));
  const dismiss = useCallback((key: string) => {
    setDismissed((d) => {
      const next = [...d.filter((k) => k !== key), key].slice(-MAX);
      try {
        localStorage.setItem(DISMISSED_TIPS_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);
  return { isDismissed: (key: string) => dismissed.includes(key), dismiss };
}
