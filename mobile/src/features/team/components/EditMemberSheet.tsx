import * as React from "react";
import { Alert, View } from "react-native";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { CheckRow } from "@/components/ui/CheckRow";
import { Field } from "@/components/ui/Field";
import { Segmented } from "@/components/ui/Segmented";
import { Sheet } from "@/components/ui/Sheet";
import { ErrorText } from "@/components/ui/States";
import { Text } from "@/components/ui/Text";
import type { OrgLocation } from "@/context/OrgContext";
import type { LocationRole } from "@/lib/roles";
import { usePositions } from "@/features/positions/hooks/usePositions";
import { apiErrorMessage, useRemoveMember, useUpdateMember, type TeamMember } from "../hooks/useTeam";

/**
 * Change someone's positions, access and locations, or remove them. Same
 * rules as web's EditMemberPanel: only the owner changes an admin or makes
 * someone an admin; the owner can't be changed; any admin sets positions.
 */
export function EditMemberSheet({
  member,
  orgId,
  orgLocations,
  actorIsOwner,
  onClose,
}: {
  member: TeamMember;
  orgId: string;
  orgLocations: OrgLocation[];
  actorIsOwner: boolean;
  onClose: () => void;
}) {
  const { data: positions = [] } = usePositions(orgId);
  const update = useUpdateMember(orgId);
  const remove = useRemoveMember(orgId);
  const [orgRole, setOrgRole] = React.useState<"admin" | "member">(member.role === "admin" ? "admin" : "member");
  const [assignments, setAssignments] = React.useState<Record<string, LocationRole>>(
    Object.fromEntries(member.locations.map((l) => [l.id, l.role]))
  );
  const [positionIds, setPositionIds] = React.useState<string[]>(member.positions.map((p) => p.id));

  const isOwner = member.role === "owner";
  const canEditAccess = !isOwner && (actorIsOwner || member.role !== "admin");
  const canChangeOrgRole = actorIsOwner && !isOwner;
  const showLocations = orgRole === "member";
  const busy = update.isPending || remove.isPending;
  const name = `${member.firstName} ${member.lastName}`.trim() || member.email;

  function close() {
    if (busy) return;
    onClose();
  }

  function save() {
    update.mutate(
      {
        userId: member.userId,
        positionIds,
        ...(canChangeOrgRole ? { role: orgRole } : {}),
        ...(canEditAccess && showLocations ? { locations: Object.entries(assignments).map(([locationId, role]) => ({ locationId, role })) } : {}),
      },
      { onSuccess: onClose }
    );
  }

  function confirmRemove() {
    Alert.alert(`Remove ${member.firstName || "them"}?`, `${name} loses access to this organization. Their past shifts stay in the schedule.`, [
      { text: "Cancel", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: () => remove.mutate({ userId: member.userId }, { onSuccess: onClose }) },
    ]);
  }

  return (
    <Sheet visible onClose={close} title="Edit member" footer={<Button label="Save changes" onPress={save} loading={update.isPending} disabled={remove.isPending} />}>
      <View>
        <Text variant="heading">{name}</Text>
        <Text variant="small" color="tx2">{member.email}</Text>
      </View>

      <Field label="Positions" hint={positions.length ? "What they can be scheduled as." : "Add positions from Team → Positions first."}>
        {positions.length > 0 && (
          <Card padded={false}>
            {positions.map((p, i) => (
              <CheckRow
                key={p.id}
                first={i === 0}
                label={p.name}
                checked={positionIds.includes(p.id)}
                onPress={() => setPositionIds((prev) => (prev.includes(p.id) ? prev.filter((x) => x !== p.id) : [...prev, p.id]))}
              />
            ))}
          </Card>
        )}
      </Field>

      {isOwner && <Text variant="small" color="tx2">This is the organization&apos;s owner. Their access can&apos;t be changed.</Text>}
      {!isOwner && !canEditAccess && <Text variant="small" color="tx2">Only the owner can change an admin&apos;s access.</Text>}

      {canEditAccess && (
        <>
          <Field label="Organization access" hint={canChangeOrgRole ? (orgRole === "admin" ? "Runs the whole organization: every location, the team and settings." : "Works at the locations below.") : "Only the owner can make someone an admin."}>
            <View pointerEvents={canChangeOrgRole ? "auto" : "none"} style={{ opacity: canChangeOrgRole ? 1 : 0.5 }}>
              <Segmented<"admin" | "member">
                options={[{ value: "member", label: "Member" }, { value: "admin", label: "Admin" }]}
                value={orgRole}
                onChange={setOrgRole}
              />
            </View>
          </Field>

          {showLocations && (
            <Field label="Locations" hint="Where they work, and whether they manage it.">
              <Card padded={false}>
                {orgLocations.map((l, i) => {
                  const role = assignments[l.id];
                  return (
                    <CheckRow
                      key={l.id}
                      first={i === 0}
                      label={l.name}
                      checked={!!role}
                      onPress={() =>
                        setAssignments((prev) => {
                          const next = { ...prev };
                          if (next[l.id]) delete next[l.id];
                          else next[l.id] = "staff";
                          return next;
                        })
                      }
                      right={
                        role ? (
                          <View style={{ width: 150 }}>
                            <Segmented<LocationRole>
                              options={[{ value: "staff", label: "Staff" }, { value: "manager", label: "Manager" }]}
                              value={role}
                              onChange={(r) => setAssignments((prev) => ({ ...prev, [l.id]: r }))}
                            />
                          </View>
                        ) : null
                      }
                    />
                  );
                })}
              </Card>
            </Field>
          )}

          <Button variant="danger" icon="user-x" label="Remove from organization" onPress={confirmRemove} loading={remove.isPending} disabled={update.isPending} />
        </>
      )}

      <ErrorText message={update.error || remove.error ? apiErrorMessage(update.error ?? remove.error, "Something went wrong. Please try again.") : null} />
    </Sheet>
  );
}
