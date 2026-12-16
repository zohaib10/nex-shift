import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useOrg } from "@/context/OrgContext";
import { isOrgAdmin, managedLocations } from "@/lib/roles";
import { Button } from "@/components/ui/Button";
import { Screen } from "@/components/ui/Screen";
import { EmptyState } from "@/components/ui/States";
import { Text } from "@/components/ui/Text";
import { InvitationList } from "./InvitationList";
import { InviteSheet } from "./InviteSheet";

/**
 * Team → Invitations: invite people, and the invites sent for every location
 * you manage (all of them for admins). Managers invite staff only.
 */
export function InvitationsView() {
  const qc = useQueryClient();
  const { activeOrg } = useOrg();
  const [inviting, setInviting] = React.useState(false);
  const managed = managedLocations(activeOrg);
  if (!activeOrg || managed.length === 0) {
    return (
      <Screen>
        <EmptyState icon="lock" title="Managers and admins" hint="People who run a location invite its team." />
      </Screen>
    );
  }
  const org = activeOrg;
  const admin = isOrgAdmin(org.role);

  return (
    <Screen onRefresh={() => qc.invalidateQueries({ queryKey: ["locationRequests"] })}>
      <Button icon="user-plus" label="Invite people" onPress={() => setInviting(true)} />
      <Text variant="small" color="tx2">{admin ? "All locations" : "Your locations"}</Text>
      <InvitationList orgId={org.id} locationId={null} />
      {inviting && (
        <InviteSheet
          onClose={() => setInviting(false)}
          orgId={org.id}
          locations={managed.map((l) => ({ id: l.id, name: l.name }))}
          lockedLocationId={null}
          canInviteAnyRole={admin}
          allLocationIds={org.locations.map((l) => l.id)}
        />
      )}
    </Screen>
  );
}
