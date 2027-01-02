const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const WEEKDAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const weekdayShort = (i: number) => WEEKDAYS[i];

export const fmtNumber = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 1 });
export const fmtHours = (h: number) => `${fmtNumber(h)} h`;
export const fmtPct = (n: number | null) => (n === null ? "—" : `${n.toLocaleString("en-US", { maximumFractionDigits: 1 })}%`);

/** "Jan 4" from a "YYYY-MM-DD" day (no timezone involved). */
export function fmtDay(day: string, withYear = false): string {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(withYear ? { year: "numeric" } : {}),
    timeZone: "UTC",
  });
}

/** "Jan 4 – Jan 10, 2027", or one day. */
export function fmtRange(from: string, to: string): string {
  if (from === to) return fmtDay(from, true);
  const sameYear = from.slice(0, 4) === to.slice(0, 4);
  return `${fmtDay(from, !sameYear)} – ${fmtDay(to, true)}`;
}

/** "9 AM", "12 PM". */
export function fmtHour(h: number): string {
  const x = ((h % 24) + 24) % 24;
  return `${x % 12 === 0 ? 12 : x % 12} ${x < 12 ? "AM" : "PM"}`;
}

/** "3.5 h" / "2 d 4 h" for a decision time. */
export function fmtDuration(hours: number | null): string {
  if (hours === null) return "—";
  if (hours < 48) return `${fmtNumber(hours)} h`;
  return `${Math.floor(hours / 24)} d ${Math.round(hours % 24)} h`;
}

export type Tone = "good" | "bad" | "neutral";

/** A comparison line for a KPI card; `null` when there's nothing to compare with. */
export interface Comparison {
  text: string;
  tone: Tone;
}

export function pctChange(changePct: number | null): Comparison | null {
  if (changePct === null) return null;
  const sign = changePct > 0 ? "+" : "";
  // More or fewer scheduled hours isn't good or bad in itself.
  return { text: `${sign}${fmtNumber(changePct)}% vs previous period`, tone: "neutral" };
}

export function ptsChange(pts: number | null, higherIsBetter: boolean): Comparison | null {
  if (pts === null) return null;
  if (pts === 0) return { text: "No change vs previous period", tone: "neutral" };
  const sign = pts > 0 ? "+" : "−";
  const good = pts > 0 === higherIsBetter;
  return { text: `${sign}${fmtNumber(Math.abs(pts))} percentage points`, tone: good ? "good" : "bad" };
}

export function countChange(change: number | null, noun: string): Comparison | null {
  if (change === null) return null;
  if (change === 0) return { text: "Same as previous period", tone: "neutral" };
  return {
    text: `${Math.abs(change)} ${change < 0 ? "fewer" : "more"} ${noun} than previous period`,
    tone: change < 0 ? "good" : "bad",
  };
}

export const REQUEST_TYPE_LABEL = { time_off: "Time off", time_change: "Time change", swap: "Swap" } as const;
export const REQUEST_STATUS_LABEL: Record<string, string> = {
  awaiting_coworker: "Waiting on coworker",
  pending: "Waiting on manager",
  approved: "Approved",
  denied: "Denied",
  declined: "Declined by coworker",
  cancelled: "Withdrawn or cancelled",
};
