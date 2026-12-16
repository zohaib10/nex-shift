import { Pressable, View } from "react-native";
import { router, type Href } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { useOrg } from "@/context/OrgContext";
import { canCreateOrg, isOrgAdmin, managedLocations } from "@/lib/roles";
import { Card } from "@/components/ui/Card";
import { SectionTitle } from "@/components/ui/States";
import { Text } from "@/components/ui/Text";
import { useColors } from "@/theme/useColors";

type Link = { icon: React.ComponentProps<typeof Feather>["name"]; label: string; hint: string; href: Href };

/**
 * Me → Manage: the organization pages a person's role allows, as the web's
 * sidebar shows them. Locations and positions for admins, the team for
 * anyone who manages a location, and adding an organization for those who may.
 */
export function ManageLinks() {
  const c = useColors();
  const { orgs, activeOrg } = useOrg();
  const admin = isOrgAdmin(activeOrg?.role);
  const links: Link[] = [
    ...(admin ? [{ icon: "map-pin" as const, label: "Locations", hint: "Addresses, time zones and opening hours", href: "/locations" as Href }] : []),
    ...(managedLocations(activeOrg).length > 0 ? [{ icon: "users" as const, label: "Team", hint: admin ? "People, access and invites" : "Invites for your locations", href: "/team" as Href }] : []),
    ...(admin ? [{ icon: "tag" as const, label: "Positions", hint: "The jobs people are scheduled as", href: "/positions" as Href }] : []),
    ...(orgs.length > 0 && canCreateOrg(orgs) ? [{ icon: "plus-circle" as const, label: "Add an organization", hint: "Set up another practice you run", href: "/onboarding" as Href }] : []),
  ];
  if (!links.length) return null;
  return (
    <>
      <SectionTitle title="Manage" hint={activeOrg?.name} />
      <Card padded={false}>
        {links.map((l, i) => (
          <Pressable
            key={l.label}
            onPress={() => router.push(l.href)}
            accessibilityRole="button"
            style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderTopWidth: i ? 1 : 0, borderTopColor: c.brd, backgroundColor: pressed ? c.surf2 : "transparent" })}
          >
            <Feather name={l.icon} size={18} color={c.acc} />
            <View style={{ flex: 1 }}>
              <Text weight="600">{l.label}</Text>
              <Text variant="caption" color="tx2">{l.hint}</Text>
            </View>
            <Feather name="chevron-right" size={18} color={c.tx3} />
          </Pressable>
        ))}
      </Card>
    </>
  );
}
