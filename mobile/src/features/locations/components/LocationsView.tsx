import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useOrg } from "@/context/OrgContext";
import { isOrgAdmin } from "@/lib/roles";
import { Button } from "@/components/ui/Button";
import { Screen } from "@/components/ui/Screen";
import { EmptyState } from "@/components/ui/States";
import { Text } from "@/components/ui/Text";
import { useTeam } from "@/features/team/hooks/useTeam";
import { LocationCard } from "./LocationCard";
import { LocationEditorSheet } from "./LocationEditorSheet";
import { LocationHoursSheet } from "./LocationHoursSheet";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Every location in the active org: add one, fix its address, set its hours. Admins only, as on the web. */
export function LocationsView() {
  const qc = useQueryClient();
  const { activeOrg } = useOrg();
  const { data: members } = useTeam(activeOrg?.id ?? null);
  // null = closed; "new" = adding; otherwise the location id.
  const [detailsFor, setDetailsFor] = React.useState<string | null>(null);
  const [hoursFor, setHoursFor] = React.useState<string | null>(null);

  if (!activeOrg || !isOrgAdmin(activeOrg.role)) {
    return (
      <Screen>
        <EmptyState icon="lock" title="Admins only" hint="Organization owners and admins manage locations." />
      </Screen>
    );
  }
  const org = activeOrg;
  const editing = org.locations.find((l) => l.id === detailsFor) ?? null;
  const hoursLocation = org.locations.find((l) => l.id === hoursFor) ?? null;

  // Admins work everywhere without being listed, so these are the people placed at each location.
  function peopleAt(locationId: string): string | undefined {
    if (!members) return undefined;
    const roles = members.flatMap((m) => m.locations.filter((l) => l.id === locationId).map((l) => l.role));
    if (roles.length === 0) return "No one assigned yet";
    const managers = roles.filter((r) => r === "manager").length;
    const staff = roles.length - managers;
    return [staff ? `${staff} staff` : "", managers ? plural(managers, "manager") : ""].filter(Boolean).join(" · ");
  }

  return (
    <Screen onRefresh={() => qc.invalidateQueries({ queryKey: ["orgs"] })}>
      <Text variant="small" color="tx2">
        Each location&apos;s address sets its time zone; its opening hours are what coverage gaps are measured against.
      </Text>
      <Button icon="plus" label="Add location" onPress={() => setDetailsFor("new")} />
      {org.locations.length === 0 ? (
        <EmptyState icon="map-pin" title="No locations yet" hint="Add the places your team works." />
      ) : (
        org.locations.map((l) => (
          <LocationCard key={l.id} location={l} people={peopleAt(l.id)} onEdit={() => setDetailsFor(l.id)} onHours={() => setHoursFor(l.id)} />
        ))
      )}

      {/* Mounted only while open, so each opening starts from the saved values. */}
      {detailsFor && (
        <LocationEditorSheet key={detailsFor} visible orgId={org.id} location={editing} onClose={() => setDetailsFor(null)} />
      )}
      {hoursLocation && <LocationHoursSheet key={hoursLocation.id} visible orgId={org.id} location={hoursLocation} onClose={() => setHoursFor(null)} />}
    </Screen>
  );
}
