import { Pressable, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import type { OrgLocation } from "@/context/OrgContext";
import { LOCATION_ROLE_LABEL } from "@/lib/roles";
import { Card } from "@/components/ui/Card";
import { Text } from "@/components/ui/Text";
import { useColors } from "@/theme/useColors";

/** Locations as tappable rows, with your role at each. */
export function LocationList({ locations, onPick, selected }: { locations: OrgLocation[]; onPick?: (id: string) => void; selected?: string | null }) {
  const c = useColors();
  return (
    <Card padded={false}>
      {locations.map((l, i) => (
        <Pressable
          key={l.id}
          disabled={!onPick}
          onPress={() => onPick?.(l.id)}
          style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 15, paddingVertical: 13, borderTopWidth: i ? 1 : 0, borderTopColor: c.brd, backgroundColor: pressed ? c.surf2 : "transparent" })}
        >
          <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: c.acc }} />
          <Text style={{ flex: 1 }} numberOfLines={1}>{l.name}</Text>
          <Text variant="caption" color="tx3">{LOCATION_ROLE_LABEL[l.role]}</Text>
          {selected === l.id ? <Feather name="check" size={16} color={c.acc} /> : onPick ? <Feather name="chevron-right" size={16} color={c.tx3} /> : null}
        </Pressable>
      ))}
    </Card>
  );
}
