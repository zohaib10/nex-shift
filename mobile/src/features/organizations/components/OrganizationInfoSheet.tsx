import { View } from "react-native";
import type { UserOrg } from "@/context/OrgContext";
import { ORG_ROLE_LABEL } from "@/lib/roles";
import { Card } from "@/components/ui/Card";
import { Sheet } from "@/components/ui/Sheet";
import { Text } from "@/components/ui/Text";
import { useColors } from "@/theme/useColors";

/** Organization settings → Organization information: its name, your role and its locations. Read-only: the API has no way to edit an organization yet. */
export function OrganizationInfoSheet({ org, onClose }: { org: UserOrg; onClose: () => void }) {
  const c = useColors();
  const rows: [string, string][] = [
    ["Name", org.name],
    ["Your role", ORG_ROLE_LABEL[org.role]],
    ["Locations", org.locations.map((l) => l.name).join(", ") || "None yet"],
  ];
  return (
    <Sheet visible onClose={onClose} title="Organization information">
      <Card padded={false}>
        {rows.map(([label, value], i) => (
          <View key={label} style={{ padding: 14, gap: 2, borderTopWidth: i ? 1 : 0, borderTopColor: c.brd }}>
            <Text variant="caption" color="tx2">{label}</Text>
            <Text>{value}</Text>
          </View>
        ))}
      </Card>
      <Text variant="caption" color="tx3">Organization details can&apos;t be edited yet.</Text>
    </Sheet>
  );
}
