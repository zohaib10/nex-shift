import { Alert } from "react-native";
import { router } from "expo-router";
import type { UserOrg } from "@/context/OrgContext";
import { Sheet } from "@/components/ui/Sheet";
import { EmptyState, ErrorText, Loading } from "@/components/ui/States";
import { DeleteOrganizationStep } from "@/features/account/components/DeleteOrganizationStep";
import { TransferOwnershipStep } from "@/features/account/components/TransferOwnershipStep";
import { accountErrorMessage, useDeleteOrganization, useDeletionPreview, useTransferOwnership } from "@/features/account/hooks/useAccount";

/**
 * Organization settings → Danger zone: transfer ownership or delete the
 * organization, with the same steps (and recent sign-in) as inside account
 * deletion. Who can take over, and whether the sign-in is recent enough,
 * come from the account deletion preview, which lists what the person owns.
 * Mount it only while open.
 */
export function OrganizationOwnerSheet({ org, action, onClose }: { org: UserOrg; action: "transfer" | "delete"; onClose: () => void }) {
  const preview = useDeletionPreview(true);
  const transfer = useTransferOwnership(org.id);
  const deleteOrg = useDeleteOrganization(org.id);
  const busy = transfer.isPending || deleteOrg.isPending;
  const owned = preview.data?.ownedOrganizations.find((o) => o.id === org.id);
  const close = () => !busy && onClose();

  const common = {
    providers: preview.data?.providers ?? [],
    reauthRequired: !!preview.data?.reauthRequired,
    onReauthed: () => void preview.refetch(),
    onBack: close,
  };

  return (
    <Sheet visible onClose={close} title={action === "transfer" ? "Transfer ownership" : "Delete organization"}>
      {preview.isLoading ? (
        <Loading />
      ) : preview.error ? (
        <ErrorText message={accountErrorMessage(preview.error, "Couldn't load the organization. Try again.")} />
      ) : !owned ? (
        <EmptyState icon="lock" title="Owners only" hint={`Only the owner of ${org.name} can do this.`} />
      ) : action === "transfer" ? (
        owned.eligibleNewOwners.length === 0 ? (
          <EmptyState icon="user-x" title="No admins to hand it to" hint="Ownership can only go to an admin. Make someone an admin in Team → Team members, then come back." />
        ) : (
          <TransferOwnershipStep
            {...common}
            org={owned}
            transfer={transfer}
            onDone={(name) => {
              onClose();
              Alert.alert("Ownership transferred", `${name} now owns ${org.name}. You're an admin there.`);
            }}
          />
        )
      ) : (
        <DeleteOrganizationStep
          {...common}
          org={owned}
          deleteOrg={deleteOrg}
          onDone={() => {
            onClose();
            // Its settings page no longer exists; the org list has already refreshed.
            if (router.canGoBack()) router.back();
            Alert.alert("Organization deleted", `${org.name} was deleted.`);
          }}
        />
      )}
    </Sheet>
  );
}
