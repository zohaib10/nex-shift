import * as React from "react";
import { Alert, Pressable, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/Button";
import { ErrorText } from "@/components/ui/States";
import { Text } from "@/components/ui/Text";
import { useColors } from "@/theme/useColors";
import { accountErrorMessage, apiErrorCode, type DeletionPreview, type useTransferOwnership } from "../hooks/useAccount";
import { ConfirmIdentity } from "./ConfirmIdentity";

type OwnedOrg = DeletionPreview["ownedOrganizations"][number];

/**
 * Pick an admin to own the organization, confirm it's you (a recent
 * sign-in, as for deleting), confirm the choice, transfer. The backend checks
 * they're still an active admin. Mirrors web's TransferOwnershipPanel.
 */
export function TransferOwnershipStep({
  org,
  providers,
  reauthRequired,
  transfer,
  onReauthed,
  onBack,
  onDone,
}: {
  org: OwnedOrg;
  providers: string[];
  /** From the deletion preview: their last sign-in is too old. */
  reauthRequired: boolean;
  transfer: ReturnType<typeof useTransferOwnership>;
  /** After confirming it's them, so the preview can refresh. */
  onReauthed: () => void;
  onBack: () => void;
  /** After it succeeds, with the new owner's name. */
  onDone: (newOwnerName: string) => void;
}) {
  const c = useColors();
  const { profile } = useAuth();
  const [userId, setUserId] = React.useState<string | null>(null);
  const [needsReauth, setNeedsReauth] = React.useState(false);
  const reauth = needsReauth || reauthRequired;
  const chosen = org.eligibleNewOwners.find((a) => a.userId === userId);

  function confirm() {
    if (!chosen || reauth || transfer.isPending) return;
    Alert.alert(
      `Transfer ${org.name}?`,
      `${chosen.name} becomes the owner, with full control including deleting it. You'll stay on as an admin.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Transfer",
          style: "destructive",
          onPress: () =>
            transfer.mutate(
              { userId: chosen.userId },
              {
                onSuccess: () => onDone(chosen.name),
                onError: (err) => {
                  if (apiErrorCode(err) === "REAUTH_REQUIRED") setNeedsReauth(true);
                },
              }
            ),
        },
      ]
    );
  }

  return (
    <>
      <Text color="tx2">
        Choose who will own <Text weight="600">{org.name}</Text>. Ownership can only go to an admin.
      </Text>
      <View accessibilityRole="radiogroup" style={{ gap: 8 }}>
        {org.eligibleNewOwners.map((a) => {
          const selected = a.userId === userId;
          return (
            <Pressable
              key={a.userId}
              onPress={() => setUserId(a.userId)}
              disabled={transfer.isPending}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: selected ? c.acc : c.brd2, backgroundColor: selected ? c.accBg : "transparent" }}
            >
              <Feather name={selected ? "check-circle" : "circle"} size={18} color={selected ? c.acc : c.tx3} />
              <Text weight="500" style={{ flex: 1 }}>{a.name}</Text>
            </Pressable>
          );
        })}
      </View>
      {reauth && (
        <ConfirmIdentity
          providers={providers}
          email={profile?.email ?? ""}
          onConfirmed={() => {
            setNeedsReauth(false);
            transfer.reset();
            onReauthed();
          }}
        />
      )}
      <ErrorText
        message={
          transfer.error && apiErrorCode(transfer.error) !== "REAUTH_REQUIRED"
            ? accountErrorMessage(transfer.error, "Couldn't transfer ownership. Try again.")
            : null
        }
      />
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Button label="Back" variant="secondary" onPress={onBack} disabled={transfer.isPending} style={{ flex: 1 }} />
        <Button label="Transfer ownership" onPress={confirm} loading={transfer.isPending} disabled={!chosen || reauth} style={{ flex: 1 }} />
      </View>
    </>
  );
}
