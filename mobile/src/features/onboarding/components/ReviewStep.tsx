import { View } from "react-native";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Field } from "@/components/ui/Field";
import { Text } from "@/components/ui/Text";
import { TextField } from "@/components/ui/TextField";
import { useColors } from "@/theme/useColors";

export interface AppliedPromo {
  id: string;
  maxMembers: number;
  code: string;
}

/** Step 4: a promo code, and a summary before creating. Mirrors web's PromoConfirmStep. */
export function ReviewStep({
  summary,
  promo,
  promoInput,
  promoError,
  validatingPromo,
  onPromoInput,
  onApplyPromo,
  onRemovePromo,
}: {
  summary: { orgName: string; locationName: string; timezoneLabel: string; inviteCount: number };
  promo: AppliedPromo | null;
  promoInput: string;
  promoError: string | null;
  validatingPromo: boolean;
  onPromoInput: (v: string) => void;
  onApplyPromo: () => void;
  onRemovePromo: () => void;
}) {
  const c = useColors();
  const rows = [
    { label: "Organization", value: summary.orgName || "—" },
    { label: "Location", value: summary.locationName || "—" },
    { label: "Time zone", value: summary.timezoneLabel || "Not detected" },
    { label: "Invites", value: summary.inviteCount > 0 ? `${summary.inviteCount} ${summary.inviteCount === 1 ? "person" : "people"}` : "None yet" },
    { label: "Plan", value: promo ? `Free · up to ${promo.maxMembers} members (promo)` : "Free · up to 5 members", accent: !!promo },
  ];

  return (
    <>
      {promo ? (
        <Card style={{ flexDirection: "row", alignItems: "center", gap: 10, borderColor: c.acc }}>
          <View style={{ flex: 1 }}>
            <Text weight="600" color="acc">Promo {promo.code} applied</Text>
            <Text variant="small" color="tx2">You get {promo.maxMembers} free staff members.</Text>
          </View>
          <Button size="sm" variant="ghost" label="Remove" onPress={onRemovePromo} />
        </Card>
      ) : (
        <Field label="Promo code" error={promoError} hint="Optional">
          <View style={{ flexDirection: "row", gap: 8 }}>
            <View style={{ flex: 1 }}>
              <TextField value={promoInput} onChangeText={onPromoInput} placeholder="Enter code" autoCapitalize="characters" autoCorrect={false} returnKeyType="done" onSubmitEditing={onApplyPromo} />
            </View>
            <Button label="Apply" variant="secondary" onPress={onApplyPromo} loading={validatingPromo} disabled={!promoInput.trim()} />
          </View>
        </Field>
      )}

      <Card padded={false}>
        <View style={{ paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: c.brd }}>
          <Text variant="eyebrow" color="tx3">Summary</Text>
        </View>
        {rows.map((r, i) => (
          <View key={r.label} style={{ flexDirection: "row", justifyContent: "space-between", gap: 12, paddingHorizontal: 14, paddingVertical: 11, borderTopWidth: i ? 1 : 0, borderTopColor: c.brd }}>
            <Text variant="small" color="tx2">{r.label}</Text>
            <Text variant="small" weight="600" color={r.accent ? "acc" : "tx"} style={{ flexShrink: 1, textAlign: "right" }}>{r.value}</Text>
          </View>
        ))}
      </Card>
    </>
  );
}
