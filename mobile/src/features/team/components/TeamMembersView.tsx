import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useOrg } from "@/context/OrgContext";
import { isOrgAdmin } from "@/lib/roles";
import { Card } from "@/components/ui/Card";
import { Screen } from "@/components/ui/Screen";
import { EmptyState, ErrorText, Loading } from "@/components/ui/States";
import { apiErrorMessage, useTeam, type TeamMember } from "../hooks/useTeam";
import { EditMemberSheet } from "./EditMemberSheet";
import { MemberRow } from "./MemberRow";

/** Team → Team members: everyone in the active org; tap someone to change their access, locations and positions, or remove them. Admins only. */
export function TeamMembersView() {
  const qc = useQueryClient();
  const { activeOrg } = useOrg();
  const admin = isOrgAdmin(activeOrg?.role);
  const team = useTeam(admin && activeOrg ? activeOrg.id : null);
  const [editing, setEditing] = React.useState<TeamMember | null>(null);

  if (!activeOrg || !admin) {
    return (
      <Screen>
        <EmptyState icon="lock" title="Admins only" hint="Organization owners and admins manage team members." />
      </Screen>
    );
  }
  const org = activeOrg;

  return (
    <Screen onRefresh={() => qc.invalidateQueries({ predicate: (q) => ["team", "positions"].includes(String(q.queryKey[0])) })}>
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
