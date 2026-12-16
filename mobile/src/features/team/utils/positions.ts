// Copied from web/src/features/team/utils/positions.ts — keep the two in step.
import type { TeamMember } from "../hooks/useTeam";

/**
 * Workers who can't be matched to a shift that needs a position. Admins and
 * owners run the org and aren't counted; they're often not on the roster.
 */
export function needsPosition(m: TeamMember): boolean {
  return m.role === "member" && m.positions.length === 0;
}
