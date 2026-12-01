"use client";

import * as React from "react";
import { BadgeCheck } from "lucide-react";
import { SetupPrompt } from "@/components/SetupPrompt";
import { useTeam } from "../hooks/useTeam";
import { needsPosition } from "../utils/positions";
import { AssignPositionsPanel } from "./AssignPositionsPanel";

/** Admin nudge for workers with no position (RN, CNA…), who can't be matched to shifts that need one. */
export function PositionsPrompt({
  orgId,
  locationId,
  onDismiss,
}: {
  orgId: string;
  /** The selected location, or null for the whole org. */
  locationId: string | null;
  onDismiss?: () => void;
}) {
  const { data: members = [] } = useTeam(orgId);
  const [assigning, setAssigning] = React.useState(false);
  const unassigned = members.filter((m) => needsPosition(m) && (!locationId || m.locations.some((l) => l.id === locationId)));

  // The panel stays mounted while it saves, even once nobody is left without a position.
  const panel = <AssignPositionsPanel open={assigning} onClose={() => setAssigning(false)} orgId={orgId} members={unassigned} />;
  if (unassigned.length === 0) return panel;

  const names = unassigned.map((m) => `${m.firstName} ${m.lastName}`.trim() || m.email);
  const who =
    names.length === 1
      ? `${names[0]} doesn't`
      : names.length === 2
        ? `${names[0]} and ${names[1]} don't`
        : `${names[0]}, ${names[1]} and ${names.length - 2} other${names.length === 3 ? "" : "s"} don't`;

  return (
    <>
      <SetupPrompt
        icon={BadgeCheck}
        title="Assign positions"
        action={{ label: "Assign positions", onClick: () => setAssigning(true) }}
        onDismiss={onDismiss}
        dismissLabel="Hide positions reminder"
      >
        {who} have a position yet, so they can&apos;t be matched to shifts that need one.
      </SetupPrompt>
      {panel}
    </>
  );
}
