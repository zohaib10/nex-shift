import { useSyncExternalStore } from "react";

/**
 * The tab bar's measured height (with the home-indicator space), reported by
 * the tabs layout, for things floating above it (Nia's docked robot). Zero
 * until it has been laid out.
 */
let height = 0;
const listeners = new Set<() => void>();

export function reportTabBarHeight(next: number) {
  const rounded = Math.round(next);
  if (rounded === height) return;
  height = rounded;
  listeners.forEach((l) => l());
}

export function useTabBarHeight() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => height,
  );
}
