import { useSyncExternalStore } from "react";

const subscribe = (query: string) => (cb: () => void) => {
  const mq = window.matchMedia(query);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};

/** Whether the person asked for less motion (prefers-reduced-motion). */
export function useReducedMotion() {
  return useSyncExternalStore(
    subscribe("(prefers-reduced-motion: reduce)"),
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => false,
  );
}

const onVisibility = (cb: () => void) => {
  document.addEventListener("visibilitychange", cb);
  return () => document.removeEventListener("visibilitychange", cb);
};

/** False while the tab is in the background, so animations can rest. */
export function usePageVisible() {
  return useSyncExternalStore(onVisibility, () => document.visibilityState === "visible", () => true);
}
