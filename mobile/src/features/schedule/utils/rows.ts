import type { Position } from "@/features/positions/hooks/usePositions";
import type { RosterMember } from "../hooks/useRoster";
import type { Shift } from "../hooks/useShifts";
import { OPEN_ROW, totalHours } from "./group";
import { formatHours } from "./time";

/** A person (or Open shifts) in the manager's schedule. Data only; the screen draws it. */
export interface ScheduleRow {
  /** A user id, or OPEN_ROW. */
  id: string;
  label: string;
  positions: Position[];
  /** Shown when they have no positions, e.g. "staff", "No longer here". */
  note: string | null;
  /** Their hours this week, e.g. "16h". */
  hours: string | null;
}

/**
 * Open shifts first, then everyone who works here. Same rules as web's
 * ScheduleBoard buildRows: admins only in weeks they have shifts here (the
 * viewer always), and people who've left keep a row while they have shifts.
 */
export function buildRows(roster: RosterMember[], shifts: Shift[], viewerId: string | null): ScheduleRow[] {
  const withShifts = new Set(shifts.map((s) => s.userId).filter(Boolean));
  const shown = roster
    .filter((m) => m.role !== "admin" || withShifts.has(m.userId) || m.userId === viewerId)
    .sort((a, b) => Number(b.userId === viewerId) - Number(a.userId === viewerId));
  const hoursFor = (id: string | null) => {
    const h = totalHours(shifts.filter((s) => s.userId === id));
    return h > 0 ? formatHours(h) : null;
  };

  const rows: ScheduleRow[] = [
    { id: OPEN_ROW, label: "Open shifts", positions: [], note: "Not assigned yet", hours: hoursFor(null) },
    ...shown.map((m) => ({
      id: m.userId,
      label: `${`${m.firstName} ${m.lastName}`.trim() || "Unnamed"}${m.userId === viewerId ? " (you)" : ""}`,
      positions: m.positions,
      note: m.positions.length ? null : m.role,
      hours: hoursFor(m.userId),
    })),
  ];
  const known = new Set(shown.map((m) => m.userId));
  for (const s of shifts) {
    if (s.user && !known.has(s.user.id)) {
      known.add(s.user.id);
      rows.push({ id: s.user.id, label: `${s.user.firstName} ${s.user.lastName}`.trim(), positions: [], note: "No longer here", hours: hoursFor(s.user.id) });
    }
  }
  return rows;
}
