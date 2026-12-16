import type { TeamMember } from "@/features/team/hooks/useTeam";

/** The people placed at a location, managers first. Admins work everywhere without being placed, so they aren't counted. */
export function membersAt(members: TeamMember[], locationId: string): (TeamMember & { locationRole: "manager" | "staff" })[] {
  return members
    .flatMap((m) => {
      const here = m.locations.find((l) => l.id === locationId);
      return here ? [{ ...m, locationRole: here.role }] : [];
    })
    .sort((a, b) => (a.locationRole === b.locationRole ? `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`) : a.locationRole === "manager" ? -1 : 1));
}

export const formatAddress = (l: { address?: string | null; city?: string | null; state?: string | null; zip?: string | null }) =>
  [l.address, l.city, [l.state, l.zip].filter(Boolean).join(" ")].filter(Boolean).join(", ");
