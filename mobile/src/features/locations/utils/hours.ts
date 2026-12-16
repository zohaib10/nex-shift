// Copied from web/src/features/locations/utils/hours.ts — keep the two in step.
import type { WeeklyWindow } from "@/lib/weekly-hours/draft";
import { formatWindows } from "@/lib/weekly-hours/minutes";

const SHORT_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/**
 * Opening hours in a line, grouping consecutive days with the same hours:
 * "Mon–Fri 9a–5p · Sat 10a–2p". Days not listed are closed.
 */
export function summarizeHours(hours: WeeklyWindow[]): string {
  const byDay = SHORT_DAYS.map((_, d) => formatWindows(hours.filter((h) => h.weekday === d).sort((a, b) => a.startMinute - b.startMinute)));
  if (byDay.every((t) => t === "12a–12a")) return "Open 24/7";

  const parts: string[] = [];
  for (let d = 0; d < 7; ) {
    if (!byDay[d]) { d++; continue; }
    let end = d;
    while (end + 1 < 7 && byDay[end + 1] === byDay[d]) end++;
    parts.push(`${end === d ? SHORT_DAYS[d] : `${SHORT_DAYS[d]}–${SHORT_DAYS[end]}`} ${byDay[d]}`);
    d = end + 1;
  }
  return parts.join(" · ");
}

/** "Central Time" for "America/Chicago". */
export function timeZoneName(tz: string): string {
  try {
    const part = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "longGeneric" })
      .formatToParts(new Date())
      .find((p) => p.type === "timeZoneName");
    return part?.value ?? tz;
  } catch {
    return tz.replace(/_/g, " ");
  }
}
