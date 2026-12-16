import * as React from "react";
import { Pressable, View } from "react-native";
import { router, Stack } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { useQueryClient } from "@tanstack/react-query";
import { useOrg } from "@/context/OrgContext";
import { isOrgAdmin } from "@/lib/roles";
import { Screen } from "@/components/ui/Screen";
import { EmptyState } from "@/components/ui/States";
import { Text } from "@/components/ui/Text";
import { useTeam } from "@/features/team/hooks/useTeam";
import { useColors } from "@/theme/useColors";
import { membersAt } from "../utils/team";
import { LocationCard } from "./LocationCard";
import { LocationEditorSheet } from "./LocationEditorSheet";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Me → Locations: every location in the active org, each opening its details; + adds one. Admins only, as on the web. */
export function LocationsView() {
  const c = useColors();
  const qc = useQueryClient();
  const { activeOrg } = useOrg();
  const admin = isOrgAdmin(activeOrg?.role);
  const { data: members } = useTeam(admin && activeOrg ? activeOrg.id : null);
  const [adding, setAdding] = React.useState(false);

  if (!activeOrg || !admin) {
    return (
      <Screen>
        <EmptyState icon="lock" title="Admins only" hint="Organization owners and admins manage locations." />
      </Screen>
    );
  }
  const org = activeOrg;

  return (
    <Screen onRefresh={() => Promise.all([qc.invalidateQueries({ queryKey: ["orgs"] }), qc.invalidateQueries({ queryKey: ["team", org.id] })])}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable onPress={() => setAdding(true)} accessibilityRole="button" accessibilityLabel="Add location" hitSlop={10}>
              <Feather name="plus" size={22} color={c.acc} />
            </Pressable>
          ),
        }}
      />
      <View>
        <Text variant="title">{org.name}</Text>
        <Text color="tx2" style={{ marginTop: 2 }}>{plural(org.locations.length, "location")}</Text>
      </View>
      {org.locations.length === 0 ? (
        <EmptyState icon="map-pin" title="No locations yet" hint="Tap + to add the places your team works." />
      ) : (
        org.locations.map((l) => (
          <LocationCard
            key={l.id}
            location={l}
            memberCount={members ? membersAt(members, l.id).length : undefined}
            onPress={() => router.push({ pathname: "/locations/[id]", params: { id: l.id } })}
          />
        ))
      )}
      {/* Mounted only while open, so each opening starts empty. */}
      {adding && <LocationEditorSheet visible orgId={org.id} onClose={() => setAdding(false)} />}
    </Screen>
  );
}
