import * as React from "react";
import { router } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { useOrg } from "@/context/OrgContext";
import { isOrgAdmin, managedLocations } from "@/lib/roles";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Screen } from "@/components/ui/Screen";
import { Segmented } from "@/components/ui/Segmented";
import { EmptyState, ErrorText, Loading } from "@/components/ui/States";
import { Text } from "@/components/ui/Text";
import { InvitationList } from "@/features/invites/components/InvitationList";
import { InviteSheet } from "@/features/invites/components/InviteSheet";
import { apiErrorMessage, useTeam, type TeamMember } from "../hooks/useTeam";
import { EditMemberSheet } from "./EditMemberSheet";
import { MemberRow } from "./MemberRow";

type TeamTab = "people" | "invitations";

/**
 * The team, as on the web: People (admins: everyone, edit access and
 * positions) and Invitations (for the selected location, or all you manage).
 * Anyone who manages a location can invite; managers invite staff only.
 */
export function TeamView() {
  const qc = useQueryClient();
  const { activeOrg, activeLocId } = useOrg();
  const admin = isOrgAdmin(activeOrg?.role);
  const [tab, setTab] = React.useState<TeamTab>(admin ? "people" : "invitations");
  const [inviting, setInviting] = React.useState(false);
  const [editing, setEditing] = React.useState<TeamMember | null>(null);
  const team = useTeam(admin && activeOrg ? activeOrg.id : null);

  const managed = managedLocations(activeOrg);
  if (!activeOrg || managed.length === 0) {
    return (
      <Screen>
        <EmptyState icon="lock" title="Managers and admins" hint="People who run a location manage its team." />
      </Screen>
    );
  }
  const org = activeOrg;
  const lockedLocation = managed.find((l) => l.id === activeLocId) ?? null;
  const locationName = lockedLocation?.name ?? (admin ? "All locations" : "Your locations");
  const canSeeLocation = admin || activeLocId === null || !!lockedLocation;

  return (
    <Screen onRefresh={() => qc.invalidateQueries({ predicate: (q) => ["team", "locationRequests", "positions"].includes(String(q.queryKey[0])) })}>
      {admin && (
        <Segmented<TeamTab> options={[{ value: "people", label: "People" }, { value: "invitations", label: "Invitations" }]} value={tab} onChange={setTab} />
      )}
      <Button icon="user-plus" label="Invite people" onPress={() => setInviting(true)} />

      {tab === "people" && admin ? (
        <>
          <Button size="sm" variant="secondary" icon="tag" label="Positions" onPress={() => router.push("/positions")} style={{ alignSelf: "flex-start" }} />
          {team.isLoading ? (
            <Loading />
          ) : team.error ? (
            <ErrorText message={apiErrorMessage(team.error, "Couldn't load the team.")} />
          ) : (
            <Card padded={false}>
              {(team.data ?? []).map((m, i) => (
                <MemberRow key={m.userId} member={m} first={i === 0} onPress={() => setEditing(m)} />
              ))}
            </Card>
          )}
        </>
      ) : canSeeLocation ? (
        <>
          <Text variant="small" color="tx2">{locationName}</Text>
          <InvitationList orgId={org.id} locationId={activeLocId} />
        </>
      ) : (
        <EmptyState icon="lock" title="You don't manage this location" hint="Pick a location you manage in the header." />
      )}

      {inviting && (
        <InviteSheet
          onClose={() => setInviting(false)}
          orgId={org.id}
          locations={(admin ? org.locations : managed).map((l) => ({ id: l.id, name: l.name }))}
          lockedLocationId={lockedLocation?.id ?? null}
          canInviteAnyRole={admin}
          allLocationIds={org.locations.map((l) => l.id)}
        />
      )}
      {editing && (
        <EditMemberSheet
          key={editing.userId}
          member={editing}
          orgId={org.id}
          orgLocations={org.locations}
          actorIsOwner={org.role === "owner"}
          onClose={() => setEditing(null)}
        />
      )}
    </Screen>
  );
}
