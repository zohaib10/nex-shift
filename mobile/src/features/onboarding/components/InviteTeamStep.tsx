import * as React from "react";
import { Pressable, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { TextField } from "@/components/ui/TextField";
import { useColors } from "@/theme/useColors";

const isValidEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

/**
 * Step 3 (optional): emails to invite as staff at the first location, sent
 * once the organization exists. Mirrors web's InviteTeamStep.
 */
export function InviteTeamStep({ emails, onAdd, onRemove }: { emails: string[]; onAdd: (email: string) => void; onRemove: (email: string) => void }) {
  const c = useColors();
  const [input, setInput] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);

  function add() {
    const email = input.trim().toLowerCase();
    if (!isValidEmail(email)) {
      setError("Enter a valid email");
      return;
    }
    if (emails.includes(email)) {
      setError("Already added");
      return;
    }
    onAdd(email);
    setInput("");
    setError(null);
  }

  return (
    <>
      <Text color="tx2">They&apos;ll get an email to join as staff at your first location. You can invite managers and admins later from Team.</Text>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <View style={{ flex: 1 }}>
          <TextField
            value={input}
            onChangeText={(v) => { setInput(v); setError(null); }}
            placeholder="teammate@clinic.com"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            returnKeyType="done"
            onSubmitEditing={add}
          />
        </View>
        <Button label="Add" variant="secondary" onPress={add} disabled={!input.trim()} />
      </View>
      {error && <Text variant="caption" color="red">{error}</Text>}
      {emails.length > 0 && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {emails.map((e) => (
            <View key={e} style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingLeft: 10, paddingRight: 6, paddingVertical: 6, borderRadius: 999, backgroundColor: c.surf2, borderWidth: 1, borderColor: c.brd }}>
              <Text variant="small">{e}</Text>
              <Pressable onPress={() => onRemove(e)} accessibilityLabel={`Remove ${e}`} hitSlop={8}>
                <Feather name="x" size={14} color={c.tx3} />
              </Pressable>
            </View>
          ))}
        </View>
      )}
    </>
  );
}
