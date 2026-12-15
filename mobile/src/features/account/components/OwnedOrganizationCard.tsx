import { View } from "react-native";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Text } from "@/components/ui/Text";
import { useColors } from "@/theme/useColors";
import type { DeletionPreview } from "../hooks/useAccount";

type OwnedOrg = DeletionPreview["ownedOrganizations"][number];

/** An organization blocking account deletion, with the two ways to resolve it. */
export function OwnedOrganizationCard({
  org,
  onTransfer,
  onDelete,
  disabled = false,
}: {
  org: OwnedOrg;
  onTransfer: () => void;
  onDelete: () => void;
  disabled?: boolean;
}) {
  const c = useColors();
  const admins = org.eligibleNewOwners;
  return (
    <Card style={{ gap: 10, borderColor: c.amber }}>
      <View style={{ gap: 2 }}>
        <Text weight="600">{org.name}</Text>
        <Text variant="small" color="tx2">
          {admins.length
            ? `You own it. It can go to ${admins.length === 1 ? admins[0].name : `one of ${admins.length} admins`}, or be deleted.`
            : "You own it and it has no other admins, so it can't be handed over. You can delete it, or make someone an admin on the web first."}
        </Text>
      </View>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Button
          size="sm"
          variant="secondary"
          icon="user-check"
          label="Transfer"
          onPress={onTransfer}
          disabled={disabled || admins.length === 0}
          style={{ flex: 1 }}
        />
        <Button size="sm" variant="danger" icon="trash-2" label="Delete" onPress={onDelete} disabled={disabled} style={{ flex: 1 }} />
      </View>
    </Card>
  );
}
