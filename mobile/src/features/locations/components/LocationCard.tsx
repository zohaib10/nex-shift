import { Pressable, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { Card } from "@/components/ui/Card";
import { Text } from "@/components/ui/Text";
import type { OrgLocation } from "@/context/OrgContext";
import { useColors } from "@/theme/useColors";
import { timeZoneName } from "../utils/hours";
import { formatAddress } from "../utils/team";

/** One location in the list: name and address, how many people work there, its time zone. Opens its details. */
export function LocationCard({ location, memberCount, onPress }: { location: OrgLocation; memberCount?: number; onPress: () => void }) {
  const c = useColors();
  const address = formatAddress(location);
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${location.name}. Open details`}>
      {({ pressed }) => (
        <Card padded={false} style={{ backgroundColor: pressed ? c.surf2 : c.surf }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14 }}>
            <View style={{ width: 40, height: 40, borderRadius: 10, backgroundColor: c.accBg, alignItems: "center", justifyContent: "center" }}>
              <Feather name="map-pin" size={18} color={c.acc} />
            </View>
            <View style={{ flex: 1 }}>
              <Text weight="600">{location.name}</Text>
              <Text variant="small" color={address ? "tx2" : "amber"}>{address || "No address yet"}</Text>
            </View>
            <Feather name="chevron-right" size={18} color={c.tx3} />
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, paddingHorizontal: 14, paddingVertical: 11, borderTopWidth: 1, borderTopColor: c.brd }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Feather name="users" size={14} color={c.tx3} />
              <Text variant="small" color="tx2">
                {memberCount === undefined ? "…" : `${memberCount} team member${memberCount === 1 ? "" : "s"}`}
              </Text>
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1 }}>
              <Feather name="clock" size={14} color={location.timezone ? c.tx3 : c.amber} />
              <Text variant="small" color={location.timezone ? "tx2" : "amber"} numberOfLines={1}>
                {location.timezone ? timeZoneName(location.timezone) : "No time zone"}
              </Text>
            </View>
          </View>
        </Card>
      )}
    </Pressable>
  );
}
