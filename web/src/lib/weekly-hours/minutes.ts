export const MINUTES_PER_DAY = 1440;

/** "09:30" → 570. */
export function timeToMinutes(time: string): number {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
}

/** 570 → "09:30". 1440 (end of day) → "00:00". */
export function minutesToTime(m: number): string {
  const mm = m % MINUTES_PER_DAY;
  return `${String(Math.floor(mm / 60)).padStart(2, "0")}:${String(mm % 60).padStart(2, "0")}`;
}

/** 540 → "9a", 1050 → "5:30p", 1440 → "12a". */
export function shortMinutes(m: number): string {
  const mm = m % MINUTES_PER_DAY;
  const h = Math.floor(mm / 60);
  const min = mm % 60;
  return `${h % 12 || 12}${min ? `:${String(min).padStart(2, "0")}` : ""}${h < 12 ? "a" : "p"}`;
}

export function formatWindows(windows: { startMinute: number; endMinute: number }[]): string {
  return windows.map((w) => `${shortMinutes(w.startMinute)}–${shortMinutes(w.endMinute)}`).join(", ");
}

export const WEEKDAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
