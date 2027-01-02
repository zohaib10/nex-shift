import type { HeatCell } from "../hooks/useAnalytics";

export type CellState = "covered" | "partial" | "gap" | "closed";

/** From unrounded minutes: all covered, some, none, or no opening time at all. */
export function cellState(c: HeatCell | undefined): CellState {
  if (!c || c.eligibleMinutes <= 0) return "closed";
  if (c.coveredMinutes <= 0) return "gap";
  if (c.coveredMinutes >= c.eligibleMinutes - 1e-6) return "covered";
  return "partial";
}

/** The first and last hour any location is open, or null when none is. */
export function hourSpan(cells: HeatCell[]): [number, number] | null {
  const open = cells.filter((c) => c.eligibleMinutes > 0).map((c) => c.hour);
  return open.length ? [Math.min(...open), Math.max(...open)] : null;
}
/**
 * Cell looks for the coverage heatmap. Colour plus a second cue, so it
 * doesn't rely on colour alone: partial cells are striped, gaps outlined.
 */
export const HEAT_STYLE: Record<CellState, string> = {
  covered: "bg-acc/75",
  partial: "bg-amb/80 bg-[image:repeating-linear-gradient(135deg,transparent_0_3px,rgba(255,255,255,0.28)_3px_5px)]",
  gap: "bg-red/80 ring-1 ring-inset ring-red",
  closed: "bg-surf2",
};
