import { useCallback, useEffect, useState } from "react";

/** How long Nia waits, idle and untouched, before dozing off. */
export const SLEEP_AFTER_MS = 20_000;

/**
 * Nia dozes (the sleepy animation) after a while with nobody interacting
 * with her, but only while she'd otherwise be idle: never mid-answer, while
 * listening or speaking. `wake()` is called on any interaction with her
 * (hover, focus, click, typing in the panel) and restarts the wait.
 * Returns whether she's asleep.
 */
export function useSleepy(idle: boolean) {
  const [asleep, setAsleep] = useState(false);
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (!idle) return;
    const t = setTimeout(() => setAsleep(true), SLEEP_AFTER_MS);
    return () => clearTimeout(t);
  }, [idle, round]);

  const wake = useCallback(() => {
    setAsleep(false);
    setRound((r) => r + 1);
  }, []);

  return { asleep: asleep && idle, wake };
}
