import * as React from "react";
import { Alert, Pressable, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useOrg } from "@/context/OrgContext";
import { isOrgAdmin } from "@/lib/roles";
import { apiErrorMessage } from "@/lib/api";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Field } from "@/components/ui/Field";
import { Screen } from "@/components/ui/Screen";
import { EmptyState, ErrorText, Loading } from "@/components/ui/States";
import { Text } from "@/components/ui/Text";
import { TextField } from "@/components/ui/TextField";
import { useColors } from "@/theme/useColors";
import { useCreatePosition, useDeletePosition, usePositionSuggestions, usePositions } from "../hooks/usePositions";
import { PositionChip } from "./PositionChip";

/**
 * The jobs people can be scheduled as (RN, CNA, Front desk). Admins add or
 * remove them; suggestions are common ones for the org's type. Mirrors web's PositionsCard.
 */
export function PositionsView() {
  const c = useColors();
  const { activeOrg } = useOrg();
  const orgId = activeOrg?.id ?? null;
  const admin = isOrgAdmin(activeOrg?.role);
  const { data: positions = [], isLoading } = usePositions(admin ? orgId : null);
  const { data: suggestions = [] } = usePositionSuggestions(admin ? orgId : null);
  const create = useCreatePosition(orgId);
  const remove = useDeletePosition(orgId);
  const [name, setName] = React.useState("");

  if (!admin) {
    return (
      <Screen>
        <EmptyState icon="lock" title="Admins only" hint="Organization owners and admins manage positions." />
      </Screen>
    );
  }

  function add(value = name) {
    const trimmed = value.trim();
    if (!trimmed || create.isPending) return;
    create.mutate({ name: trimmed }, { onSuccess: () => setName("") });
  }

  function confirmDelete(p: { id: string; name: string }) {
    Alert.alert(`Delete ${p.name}?`, "People lose this position, and shifts that needed it no longer require one.", [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => remove.mutate({ positionId: p.id }) },
    ]);
  }

  return (
    <Screen automaticallyAdjustKeyboardInsets>
      <Field label="Add a position">
        <View style={{ flexDirection: "row", gap: 8 }}>
          <View style={{ flex: 1 }}>
            <TextField value={name} onChangeText={setName} placeholder="e.g. RN" returnKeyType="done" onSubmitEditing={() => add()} />
          </View>
          <Button label="Add" onPress={() => add()} loading={create.isPending} disabled={!name.trim()} />
        </View>
      </Field>

      {suggestions.length > 0 && (
        <View style={{ gap: 8 }}>
          <Text variant="small" color="tx2">Suggested for your organization</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {suggestions.map((s) => (
              <Pressable
                key={s}
                onPress={() => add(s)}
                disabled={create.isPending}
                style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: c.brd2, borderStyle: "dashed" }}
              >
                <Feather name="plus" size={12} color={c.tx2} />
                <Text variant="small" color="tx2">{s}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}

      {isLoading ? (
        <Loading />
      ) : positions.length === 0 ? (
        <EmptyState icon="tag" title="No positions yet" hint="Add the jobs people can be scheduled as." />
      ) : (
        <Card padded={false}>
          {positions.map((p, i) => (
            <View key={p.id} style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 14, borderTopWidth: i ? 1 : 0, borderTopColor: c.brd }}>
              <View style={{ flex: 1 }}>
                <PositionChip position={p} />
              </View>
              <Pressable onPress={() => confirmDelete(p)} accessibilityLabel={`Delete ${p.name}`} hitSlop={10} disabled={remove.isPending}>
                <Feather name="trash-2" size={16} color={c.tx3} />
              </Pressable>
            </View>
          ))}
        </Card>
      )}
      <ErrorText message={create.error || remove.error ? apiErrorMessage(create.error ?? remove.error, "Something went wrong. Try again.") : null} />
    </Screen>
  );
}
