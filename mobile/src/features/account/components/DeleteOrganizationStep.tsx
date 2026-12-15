import * as React from "react";
import { View } from "react-native";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Field } from "@/components/ui/Field";
import { ErrorText } from "@/components/ui/States";
import { Text } from "@/components/ui/Text";
import { TextField } from "@/components/ui/TextField";
import { useColors } from "@/theme/useColors";
import { accountErrorMessage, apiErrorCode, type DeletionPreview, type useDeleteOrganization } from "../hooks/useAccount";
import { ConfirmIdentity } from "./ConfirmIdentity";

type OwnedOrg = DeletionPreview["ownedOrganizations"][number];

/**
 * Permanently delete one organization: what it removes, a recent sign-in,
 * the name typed exactly. Mirrors web's DeleteOrganizationPanel.
 */
export function DeleteOrganizationStep({
  org,
  providers,
  reauthRequired,
  deleteOrg,
  onReauthed,
  onBack,
  onDone,
}: {
  org: OwnedOrg;
  providers: string[];
  /** From the deletion preview: their last sign-in is too old. */
  reauthRequired: boolean;
  deleteOrg: ReturnType<typeof useDeleteOrganization>;
  /** After confirming it's them, so the preview can refresh. */
  onReauthed: () => void;
  onBack: () => void;
  onDone: () => void;
}) {
  const c = useColors();
  const { profile } = useAuth();
  const [typed, setTyped] = React.useState("");
  const [needsReauth, setNeedsReauth] = React.useState(false);
  const reauth = needsReauth || reauthRequired;

  function submit() {
    if (typed !== org.name || reauth || deleteOrg.isPending) return;
    deleteOrg.mutate(
      { confirmName: typed },
      {
        onSuccess: onDone,
        onError: (err) => {
          if (apiErrorCode(err) === "REAUTH_REQUIRED") setNeedsReauth(true);
        },
      }
    );
  }

  const showError = deleteOrg.error && apiErrorCode(deleteOrg.error) !== "REAUTH_REQUIRED";

  return (
    <>
      <Card style={{ gap: 3, borderColor: c.red }}>
        <Text weight="600" color="red">This permanently deletes {org.name}</Text>
        <Text variant="small" color="tx2">It can&apos;t be undone.</Text>
      </Card>
      <View style={{ gap: 6 }}>
        {[
          "Every location, shift, schedule, request, position and invite in it is deleted, past and future.",
          "Everyone loses access to it. Their NexShift accounts stay.",
          org.eligibleNewOwners.length ? "To keep it running without you, transfer ownership instead." : null,
        ]
          .filter((l): l is string => !!l)
          .map((line) => (
            <Text key={line} variant="small" color="tx2">• {line}</Text>
          ))}
      </View>

      {reauth ? (
        <ConfirmIdentity
          providers={providers}
          email={profile?.email ?? ""}
          onConfirmed={() => {
            setNeedsReauth(false);
            deleteOrg.reset();
            onReauthed();
          }}
        />
      ) : (
        <Field label={`Type ${org.name} to confirm`}>
          <TextField
            value={typed}
            onChangeText={setTyped}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="off"
            editable={!deleteOrg.isPending}
            placeholder={org.name}
          />
        </Field>
      )}

      <ErrorText message={showError ? accountErrorMessage(deleteOrg.error, "Couldn't delete the organization. Try again.") : null} />
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Button label="Back" variant="secondary" onPress={onBack} disabled={deleteOrg.isPending} style={{ flex: 1 }} />
        <Button
          label="Delete organization"
          variant="danger"
          onPress={submit}
          loading={deleteOrg.isPending}
          disabled={typed !== org.name || reauth}
          style={{ flex: 1 }}
        />
      </View>
    </>
  );
}
