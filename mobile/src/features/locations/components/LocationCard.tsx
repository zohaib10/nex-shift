import { View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Text } from "@/components/ui/Text";
import type { OrgLocation } from "@/context/OrgContext";
import { useColors } from "@/theme/useColors";
import { summarizeHours, timeZoneName } from "../utils/hours";

/** One location: address and time zone, opening hours, who's placed there. Mirrors web's LocationCard. */
export function LocationCard({ location, people, onEdit, onHours }: { location: OrgLocation; people?: string; onEdit: () => void; onHours: () => void }) {
  const c = useColors();
  const address = [location.address, location.city, [location.state, location.zip].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const hasHours = !!location.hours?.length;
  const line = (icon: React.ComponentProps<typeof Feather>["name"], text: string, warn = false) => (
    <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-start" }}>
      <Feather name={icon} size={14} color={warn ? c.amber : c.tx3} style={{ marginTop: 2 }} />
      <Text variant="small" color={warn ? "amber" : "tx2"} style={{ flex: 1 }}>{text}</Text>
    </View>
  );
  return (
    <Card style={{ gap: 10 }}>
      <Text variant="heading">{location.name}</Text>
      <View style={{ gap: 6 }}>
        {line("map-pin", address || "No address yet", !address)}
        {line("globe", location.timezone ? timeZoneName(location.timezone) : "No time zone: add the address", !location.timezone)}
        {line("clock", hasHours ? summarizeHours(location.hours!) : "No opening hours: coverage gaps can't be tracked", !hasHours)}
        {people !== undefined && line("users", people)}
      </View>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Button size="sm" variant="secondary" icon="edit-2" label="Details" onPress={onEdit} style={{ flex: 1 }} />
        <Button size="sm" variant="secondary" icon="clock" label="Hours" onPress={onHours} style={{ flex: 1 }} />
      </View>
    </Card>
  );
}
