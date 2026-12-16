import * as React from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { CheckRow } from "@/components/ui/CheckRow";
import { Field } from "@/components/ui/Field";
import { OptionPicker } from "@/components/ui/OptionPicker";
import { Sheet } from "@/components/ui/Sheet";
import { ErrorText } from "@/components/ui/States";
import { Text } from "@/components/ui/Text";
import { TextField } from "@/components/ui/TextField";
import { INVITE_ROLE_HINT, INVITE_ROLE_LABEL, type InviteRole } from "@/lib/roles";
import { useInviteMember } from "../hooks/useInvite";

/**
 * Invite someone by email. Same rules as web's InviteMemberPanel: admins and
 * owners can invite staff, managers or admins; managers only staff, to the
 * locations they manage. An admin invite covers every location. Inviting
 * while one location is selected locks the invite to it.
 */
export function InviteSheet({
  onClose,
  orgId,
  locations,
  lockedLocationId,
  canInviteAnyRole,
  allLocationIds,
}: {
  onClose: () => void;
  orgId: string;
  /** Locations the inviter can invite to: all for admins, managed ones for managers. */
  locations: { id: string; name: string }[];
  lockedLocationId: string | null;
  canInviteAnyRole: boolean;
  allLocationIds: string[];
}) {
  const invite = useInviteMember(orgId);
  const [email, setEmail] = React.useState("");
  const [role, setRole] = React.useState<InviteRole>("staff");
  const [selected, setSelected] = React.useState<string[]>(lockedLocationId ? [lockedLocationId] : locations.map((l) => l.id));
  const [emailError, setEmailError] = React.useState<string | null>(null);
  const [locationError, setLocationError] = React.useState<string | null>(null);
  const isAdminInvite = role === "admin";
  const roles: InviteRole[] = canInviteAnyRole ? ["staff", "manager", "admin"] : ["staff"];
  const lockedName = locations.find((l) => l.id === lockedLocationId)?.name;

  function close() {
    if (invite.isPending) return;
    onClose();
  }

  function send() {
    const trimmed = email.trim();
    let valid = true;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setEmailError("Enter a valid email address");
      valid = false;
    } else setEmailError(null);
    if (!isAdminInvite && selected.length === 0) {
      setLocationError("Select at least one location");
      valid = false;
    } else setLocationError(null);
    if (!valid || invite.isPending) return;
    invite.mutate({ email: trimmed, role, locationIds: isAdminInvite ? allLocationIds : selected }, { onSuccess: onClose });
  }

  return (
    <Sheet visible onClose={close} title="Invite people" footer={<Button icon="send" label="Send invite" onPress={send} loading={invite.isPending} />}>
      <Field label="Email address" required error={emailError}>
        <TextField
          value={email}
          onChangeText={(v) => { setEmail(v); setEmailError(null); }}
          placeholder="teammate@clinic.com"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
        />
      </Field>
      {roles.length > 1 && (
        <Field label="Role" hint={INVITE_ROLE_HINT[role]}>
          <OptionPicker<InviteRole> title="Role" value={role} onChange={setRole} options={roles.map((r) => ({ value: r, label: INVITE_ROLE_LABEL[r], detail: INVITE_ROLE_HINT[r] }))} />
        </Field>
      )}
      {isAdminInvite ? (
        <Text variant="small" color="tx2">Admins join the whole organization, every location included.</Text>
      ) : lockedLocationId ? (
        <Text variant="small" color="tx2">They&apos;ll join {lockedName ?? "this location"}. To invite to several, choose All locations first.</Text>
      ) : (
        <Field label="Locations" error={locationError}>
          <Card padded={false}>
            {locations.map((l, i) => (
              <CheckRow
                key={l.id}
                first={i === 0}
                label={l.name}
                checked={selected.includes(l.id)}
                onPress={() => {
                  setSelected((prev) => (prev.includes(l.id) ? prev.filter((x) => x !== l.id) : [...prev, l.id]));
                  setLocationError(null);
                }}
              />
            ))}
          </Card>
        </Field>
      )}
      <ErrorText message={invite.error ? (invite.error.response?.data?.message ?? "Couldn't send the invite. Try again.") : null} />
    </Sheet>
  );
}
