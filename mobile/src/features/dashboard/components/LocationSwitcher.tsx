import * as React from "react";
import { Pressable } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useOrg } from "@/context/OrgContext";
import { Sheet } from "@/components/ui/Sheet";
import { Text } from "@/components/ui/Text";
import { useColors } from "@/theme/useColors";
import { LocationList } from "./LocationList";

/** In the header: the location you're looking at; tap to switch. Hidden for people at one location. */
export function LocationSwitcher() {
  const c = useColors();
  const { activeOrg, activeLocId, setActiveLocId, showAllLocations } = useOrg();
  const [open, setOpen] = React.useState(false);
  if (!activeOrg || !showAllLocations || activeOrg.locations.length === 0) return null;
  const current = activeOrg.locations.find((l) => l.id === activeLocId);
  const pick = (id: string | null) => { setActiveLocId(id); setOpen(false); };
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityLabel="Switch location"
        style={{ flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 10, height: 32, borderRadius: 8, borderWidth: 1, borderColor: c.brd2, maxWidth: 170 }}
      >
        <Feather name="map-pin" size={12} color={c.tx2} />
        <Text variant="small" color="tx2" numberOfLines={1} style={{ flexShrink: 1 }}>{current?.name ?? "All locations"}</Text>
        <Feather name="chevron-down" size={12} color={c.tx3} />
      </Pressable>
      <Sheet visible={open} onClose={() => setOpen(false)} title="Location">
        <Pressable onPress={() => pick(null)} style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 15, borderRadius: 14, borderWidth: 1, borderColor: c.brd, backgroundColor: c.surf }}>
          <Text>All locations</Text>
          {!current && <Feather name="check" size={16} color={c.acc} />}
        </Pressable>
        <LocationList locations={activeOrg.locations} onPick={pick} selected={activeLocId} />
      </Sheet>
    </>
  );
}
