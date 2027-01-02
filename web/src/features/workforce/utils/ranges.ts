import { addDays, addMonths, startOfMonth, startOfWeek, type DateKey } from "@/features/schedule/utils/time";
import type { DayRange } from "../hooks/useAnalytics";

export type RangePreset = "7d" | "30d" | "90d" | "week" | "month" | "last_month" | "custom";

export const RANGE_PRESETS: { value: RangePreset; label: string }[] = [
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "90d", label: "Last 90 days" },
  { value: "week", label: "This week" },
  { value: "month", label: "This month" },
  { value: "last_month", label: "Last month" },
  { value: "custom", label: "Custom range" },
];

/** Longest range the backend accepts (days between from and to). */
export const MAX_RANGE_DAYS = 366;

/** Local days for a preset, counting back from `today` (which is included). */
export function presetRange(preset: Exclude<RangePreset, "custom">, today: DateKey): DayRange {
  switch (preset) {
    case "7d":
      return { from: addDays(today, -6), to: today };
    case "30d":
      return { from: addDays(today, -29), to: today };
    case "90d":
      return { from: addDays(today, -89), to: today };
    case "week": {
      const monday = startOfWeek(today);
      return { from: monday, to: addDays(monday, 6) };
    }
    case "month": {
      const first = startOfMonth(today);
      return { from: first, to: addDays(addMonths(first, 1), -1) };
    }
    case "last_month": {
      const first = addMonths(startOfMonth(today), -1);
      return { from: first, to: addDays(startOfMonth(today), -1) };
    }
  }
}

export function daysBetween(r: DayRange): number {
  return Math.round((Date.parse(`${r.to}T00:00:00Z`) - Date.parse(`${r.from}T00:00:00Z`)) / 86_400_000);
}
