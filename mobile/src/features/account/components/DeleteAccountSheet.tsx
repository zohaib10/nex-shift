import * as React from "react";
import { View } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Field } from "@/components/ui/Field";
import { Sheet } from "@/components/ui/Sheet";
import { ErrorText, Loading } from "@/components/ui/States";
import { Text } from "@/components/ui/Text";
import { TextField } from "@/components/ui/TextField";
import { useColors } from "@/theme/useColors";
import {
  accountErrorMessage,
  apiErrorCode,
  useDeleteAccount,
  useDeleteOrganization,
  useDeletionPreview,
  useTransferOwnership,
  type DeletionPreview,
} from "../hooks/useAccount";
import { ConfirmIdentity } from "./ConfirmIdentity";
import { DeleteOrganizationStep } from "./DeleteOrganizationStep";
import { OwnedOrganizationCard } from "./OwnedOrganizationCard";
import { TransferOwnershipStep } from "./TransferOwnershipStep";

type OwnedOrg = DeletionPreview["ownedOrganizations"][number];
type Step = { kind: "account" } | { kind: "transfer"; org: OwnedOrg } | { kind: "delete-org"; org: OwnedOrg };

/**
 * Delete your account, entirely in the app (App Store rule). Same steps as
 * web's DeleteAccountPanel: what happens, anything blocking it, confirm it's
 * you, type DELETE. Organizations you own are resolved here first, one at a
 * time: transfer to an admin, or delete. Each of those is its own step in
 * this sheet with its own confirmation and a recent sign-in; afterwards the org list and the
 * deletion preview refresh and you continue.
 */
export function DeleteAccountSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const c = useColors();
  const qc = useQueryClient();
  const { profile, signOut } = useAuth();
  const preview = useDeletionPreview(visible);
  const remove = useDeleteAccount();
  const [step, setStep] = React.useState<Step>({ kind: "account" });
  const stepOrgId = step.kind === "account" ? "" : step.org.id;
  const transfer = useTransferOwnership(stepOrgId);
  const deleteOrg = useDeleteOrganization(stepOrgId);
  const [typed, setTyped] = React.useState("");
  const [needsReauth, setNeedsReauth] = React.useState(false);
  /** What the last org step did, shown back on the account step. */
  const [notice, setNotice] = React.useState<string | null>(null);
  const email = profile?.email ?? "";
  const busy = remove.isPending || transfer.isPending || deleteOrg.isPending;

  function close() {
    if (busy) return;
    setStep({ kind: "account" });
    setTyped("");
    setNeedsReauth(false);
    setNotice(null);
    remove.reset();
    transfer.reset();
    deleteOrg.reset();
    onClose();
  }

  function openStep(next: Step) {
    transfer.reset();
    deleteOrg.reset();
    setNotice(null);
    setStep(next);
    // A fresh look at their sign-in age: both steps need a recent sign-in.
    if (next.kind !== "account") void preview.refetch();
  }

  function backToAccount(message: string | null = null) {
    setNotice(message);
    setStep({ kind: "account" });
  }

  const p = preview.data;
  const owned = p?.ownedOrganizations ?? [];
  const appleReauth = !!p?.apple.reauthRequired;
  const reauth = needsReauth || !!p?.reauthRequired || appleReauth;
  const blocked = owned.length > 0 || reauth;

  function submit() {
    if (blocked || typed !== "DELETE" || remove.isPending) return;
    remove.mutate(undefined, {
      onSuccess: async () => {
        // The account is gone (or finishing in the background): forget this
        // device's session. AuthContext then shows the login screen.
        qc.clear();
        await signOut({ local: true });
      },
      onError: (err) => {
        const code = apiErrorCode(err);
        if (code === "REAUTH_REQUIRED") setNeedsReauth(true);
        if (code === "OWNS_ORGANIZATIONS" || code === "APPLE_REAUTH_REQUIRED") void preview.refetch();
      },
    });
  }

  const errorCode = apiErrorCode(remove.error);
  const showError = remove.error && !["REAUTH_REQUIRED", "OWNS_ORGANIZATIONS", "APPLE_REAUTH_REQUIRED"].includes(errorCode ?? "");

  const title = step.kind === "transfer" ? "Transfer ownership" : step.kind === "delete-org" ? "Delete organization" : "Delete account";

  return (
    <Sheet
      visible={visible}
      onClose={close}
      title={title}
      footer={
        step.kind === "account" ? (
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Button label="Cancel" variant="secondary" onPress={close} disabled={busy} style={{ flex: 1 }} />
            <Button
              label="Delete account"
              variant="danger"
              onPress={submit}
              loading={remove.isPending}
              disabled={!p || blocked || typed !== "DELETE"}
              style={{ flex: 1 }}
            />
          </View>
        ) : undefined
      }
    >
      {step.kind === "transfer" ? (
        <TransferOwnershipStep
          org={step.org}
          providers={p?.providers ?? []}
          reauthRequired={!!p?.reauthRequired}
          transfer={transfer}
          onReauthed={() => void preview.refetch()}
          onBack={() => backToAccount()}
          onDone={(name) => backToAccount(`${name} now owns ${step.org.name}. You're an admin there.`)}
        />
      ) : step.kind === "delete-org" ? (
        <DeleteOrganizationStep
          org={step.org}
          providers={p?.providers ?? []}
          reauthRequired={!!p?.reauthRequired}
          deleteOrg={deleteOrg}
          onReauthed={() => void preview.refetch()}
          onBack={() => backToAccount()}
          onDone={() => backToAccount(`${step.org.name} was deleted.`)}
        />
      ) : preview.isLoading ? (
        <Loading />
      ) : preview.error ? (
        <ErrorText message={accountErrorMessage(preview.error, "Couldn't load your account details. Try again.")} />
      ) : p ? (
        <>
          {notice && (
            <Card style={{ borderColor: c.acc }}>
              <Text variant="small">{notice}</Text>
            </Card>
          )}

          <Card style={{ gap: 3, borderColor: c.red }}>
            <Text weight="600" color="red">This permanently deletes {email}</Text>
            <Text variant="small" color="tx2">It can&apos;t be undone, and NexShift support can&apos;t restore it.</Text>
          </Card>

          <View style={{ gap: 6 }}>
            <Text weight="600">What happens</Text>
            {[
              "Your name, email, phone number, availability and preferences are deleted.",
              p.memberships > 0
                ? `You're removed from ${p.memberships === 1 ? "your organization" : `all ${p.memberships} of your organizations`}.`
                : "You aren't in any organization.",
              "Your upcoming shifts become open shifts, and your managers are emailed to find cover. Open requests and swaps are cancelled.",
              "Past shifts and requests stay in your organizations' records, shown as “Deleted User”.",
              ...(p.apple.linked ? ["NexShift is disconnected from your Apple ID."] : []),
              "You're signed out everywhere. You can sign up again later with the same email, as a new account.",
            ].map((line) => (
              <Text key={line} variant="small" color="tx2">• {line}</Text>
            ))}
          </View>

          {owned.length > 0 && (
            <View style={{ gap: 10 }}>
              <View style={{ gap: 2 }}>
                <Text weight="600">First, hand over or delete what you own</Text>
                <Text variant="small" color="tx2">
                  Every organization needs an owner. Resolve {owned.length === 1 ? "this one" : `these ${owned.length}`}, then continue.
                </Text>
              </View>
              {owned.map((o) => (
                <OwnedOrganizationCard
                  key={o.id}
                  org={o}
                  disabled={busy}
                  onTransfer={() => openStep({ kind: "transfer", org: o })}
                  onDelete={() => openStep({ kind: "delete-org", org: o })}
                />
              ))}
            </View>
          )}

          {owned.length === 0 && reauth && (
            <ConfirmIdentity
              providers={p.providers}
              email={email}
              appleOnly={appleReauth}
              onConfirmed={() => {
                setNeedsReauth(false);
                remove.reset();
                void preview.refetch();
              }}
            />
          )}

          {!blocked && (
            <Field label="Type DELETE to confirm">
              <TextField
                value={typed}
                onChangeText={setTyped}
                autoCapitalize="characters"
                autoCorrect={false}
                autoComplete="off"
                editable={!remove.isPending}
                placeholder="DELETE"
              />
            </Field>
          )}

          {showError && <ErrorText message={accountErrorMessage(remove.error, "Couldn't delete your account. Try again.")} />}
        </>
      ) : null}
    </Sheet>
  );
}
