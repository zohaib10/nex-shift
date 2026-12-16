import * as React from "react";
import { Pressable, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useOrg } from "@/context/OrgContext";
import { ORG_ROLE_LABEL } from "@/lib/roles";
import { Card } from "@/components/ui/Card";
import { Sheet } from "@/components/ui/Sheet";
import { SectionTitle } from "@/components/ui/States";
import { Text } from "@/components/ui/Text";
import { useColors } from "@/theme/useColors";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Me → Organization: the one you're looking at, your role there, its locations; tap to switch when you're in several. */
export function OrgSwitcherCard() {
  const c = useColors();
  const { orgs, activeOrg, setActiveOrgId } = useOrg();
  const [open, setOpen] = React.useState(false);
  if (!activeOrg) return null;
  const canSwitch = orgs.length > 1;
  const detail = (o: typeof activeOrg) => `${ORG_ROLE_LABEL[o.role]} · ${plural(o.locations.length, "location")}`;

  return (
    <>
      <SectionTitle title="Organization" />
      <Pressable
        onPress={() => setOpen(true)}
        disabled={!canSwitch}
        accessibilityRole={canSwitch ? "button" : undefined}
        accessibilityLabel={canSwitch ? `Organization: ${activeOrg.name}. Switch organization` : `Organization: ${activeOrg.name}`}
      >
        {({ pressed }) => (
          <Card style={{ flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: pressed ? c.surf2 : c.surf }}>
            <Feather name="briefcase" size={18} color={c.acc} />
            <View style={{ flex: 1 }}>
              <Text weight="600" numberOfLines={1}>{activeOrg.name}</Text>
              <Text variant="caption" color="tx2">{detail(activeOrg)}</Text>
            </View>
            {canSwitch && <Feather name="chevron-down" size={18} color={c.tx3} />}
          </Card>
        )}
      </Pressable>
      <Sheet visible={open} onClose={() => setOpen(false)} title="Organization">
        <Card padded={false}>
          {orgs.map((o, i) => (
            <Pressable
              key={o.id}
              onPress={() => { setActiveOrgId(o.id); setOpen(false); }}
              accessibilityRole="radio"
              accessibilityState={{ checked: o.id === activeOrg.id }}
              style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", padding: 14, borderTopWidth: i ? 1 : 0, borderTopColor: c.brd, backgroundColor: pressed ? c.surf2 : "transparent" })}
            >
              <View style={{ flex: 1 }}>
                <Text>{o.name}</Text>
                <Text variant="caption" color="tx3">{detail(o)}</Text>
              </View>
              {o.id === activeOrg.id && <Feather name="check" size={17} color={c.acc} />}
            </Pressable>
          ))}
        </Card>
      </Sheet>
    </>
  );
}
