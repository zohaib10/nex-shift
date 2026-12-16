import * as React from "react";
import { Feather, FontAwesome } from "@expo/vector-icons";
import { useAuth } from "@/context/AuthContext";
import { MenuCard } from "@/components/ui/MenuCard";
import { MenuRow } from "@/components/ui/MenuRow";
import { Screen } from "@/components/ui/Screen";
import { SectionTitle } from "@/components/ui/States";
import { Text } from "@/components/ui/Text";
import { useColors } from "@/theme/useColors";
import { ChangePasswordSheet } from "./ChangePasswordSheet";
import { DeleteAccountSheet } from "./DeleteAccountSheet";

const METHODS = [
  { provider: "email", label: "Email and password" },
  { provider: "google", label: "Google" },
  { provider: "apple", label: "Apple" },
] as const;

/**
 * Me → Account and security: change password (email accounts), which ways
 * they can sign in (from the Supabase session; linking isn't offered), and
 * deleting the account (the whole existing flow, in its sheet).
 */
export function AccountSecurityView() {
  const c = useColors();
  const { session } = useAuth();
  const [open, setOpen] = React.useState<"password" | "delete" | null>(null);
  const providers: string[] = session?.user.app_metadata.providers ?? (session?.user.app_metadata.provider ? [session.user.app_metadata.provider] : []);
  const hasPassword = providers.includes("email");

  return (
    <Screen>
      <SectionTitle title="Security" />
      <MenuCard>
        <MenuRow
          icon="key"
          label="Change password"
          hint={hasPassword ? "Update your account password" : "You sign in with Google or Apple, so there's no password to change"}
          onPress={hasPassword ? () => setOpen("password") : undefined}
          disabled={!hasPassword}
        />
      </MenuCard>

      <SectionTitle title="Sign-in methods" />
      <MenuCard>
        {METHODS.map((m) => {
          const linked = providers.includes(m.provider);
          return (
            <MenuRow
              key={m.provider}
              leading={
                m.provider === "email" ? <Feather name="mail" size={18} color={c.acc} /> : <FontAwesome name={m.provider} size={18} color={c.acc} style={{ width: 18, textAlign: "center" }} />
              }
              label={m.label}
              right={<Text variant="small" color={linked ? "acc" : "tx3"}>{linked ? "Connected" : "Not connected"}</Text>}
            />
          );
        })}
      </MenuCard>

      <SectionTitle title="Danger zone" />
      <MenuCard>
        <MenuRow icon="trash-2" label="Delete account" hint="Permanently delete your personal account" danger onPress={() => setOpen("delete")} />
      </MenuCard>

      {open === "password" && <ChangePasswordSheet onClose={() => setOpen(null)} />}
      <DeleteAccountSheet visible={open === "delete"} onClose={() => setOpen(null)} />
    </Screen>
  );
}
