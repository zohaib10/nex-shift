import { Pressable, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { Badge } from "@/components/ui/Badge";
import { Text } from "@/components/ui/Text";
import { LOCATION_ROLE_LABEL, ORG_ROLE_LABEL } from "@/lib/roles";
import { useColors } from "@/theme/useColors";
import { PositionChip } from "@/features/positions/components/PositionChip";
import type { TeamMember } from "../hooks/useTeam";
import { needsPosition } from "../utils/positions";

/** One person on the team: name, role, where they work, their positions. Mirrors web's TeamMemberRow. */
export function MemberRow({ member, onPress, first }: { member: TeamMember; onPress?: () => void; first: boolean }) {
  const c = useColors();
  const name = `${member.firstName} ${member.lastName}`.trim() || member.email;
  const where =
    member.role === "member"
      ? member.locations.map((l) => `${l.name}${l.role === "manager" ? ` (${LOCATION_ROLE_LABEL.manager})` : ""}`).join(", ") || "No locations"
      : "All locations";
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? "button" : undefined}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, padding: 14, borderTopWidth: first ? 0 : 1, borderTopColor: c.brd, backgroundColor: pressed ? c.surf2 : "transparent" })}
    >
      <View style={{ flex: 1, gap: 4 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <Text weight="600">{name}</Text>
          {member.role !== "member" && <Badge label={ORG_ROLE_LABEL[member.role]} tone={member.role === "owner" ? "acc" : "blue"} />}
        </View>
        <Text variant="caption" color="tx2">{member.email}</Text>
        <Text variant="caption" color="tx3">{where}</Text>
        {member.positions.length > 0 ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 2 }}>
            {member.positions.map((p) => <PositionChip key={p.id} position={p} />)}
          </View>
        ) : needsPosition(member) ? (
          <Text variant="caption" color="amber">No position: can&apos;t be scheduled for shifts that need one</Text>
        ) : null}
      </View>
      {onPress && <Feather name="chevron-right" size={18} color={c.tx3} />}
    </Pressable>
  );
}
