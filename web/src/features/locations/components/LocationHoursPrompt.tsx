"use client";

import * as React from "react";
import { Clock } from "lucide-react";
import { SetupPrompt } from "@/components/SetupPrompt";
import type { UserOrg } from "@/context/OrgContext";
import { LocationHoursPanel } from "./LocationHoursPanel";

/**
 * Admin nudge for locations without opening hours, which coverage gaps need.
 * Opens the hours panel for the first one; the next one shows after saving.
 */
export function LocationHoursPrompt({
  org,
  locationId,
  onDismiss,
}: {
  org: UserOrg;
  /** The selected location, or null for all of them. */
  locationId: string | null;
  onDismiss?: () => void;
}) {
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const missing = org.locations.filter((l) => (!locationId || l.id === locationId) && !l.hours?.length);
  const editing = org.locations.find((l) => l.id === editingId);
  const first = missing[0];

  return (
    <>
      {first && (
        <SetupPrompt
          icon={Clock}
          title="Set opening hours"
          action={{ label: missing.length > 1 ? `Start with ${first.name}` : "Set hours", onClick: () => setEditingId(first.id) }}
          onDismiss={onDismiss}
          dismissLabel="Hide opening hours reminder"
        >
          {missing.length > 1
            ? `${missing.length} locations don't have opening hours yet. Add them so we can flag times nobody is scheduled.`
            : `Add ${first.name}'s opening hours so we can flag times nobody is scheduled.`}
        </SetupPrompt>
      )}
      <LocationHoursPanel open={!!editing} onClose={() => setEditingId(null)} orgId={org.id} location={editing} />
    </>
  );
}
