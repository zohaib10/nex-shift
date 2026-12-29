import { useState } from "react";
import { Modal, Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { useColors } from "@/theme/useColors";
import { NiaMascot } from "./NiaMascot";
import type { PendingInvitation } from "../types";

type Step = "choose" | "manage" | "join";
type IconName = React.ComponentProps<typeof Feather>["name"];

/**
 * The full-screen welcome for a new person without an organization (web:
 * NiaWelcome, a centered panel there): Nia's greeting and how they'll use
 * NexShift. The answer is saved on the person, so it shows once; an
 * invitation waiting for them comes first.
 */
export function NiaWelcome({
  invitations,
  busy,
  onChoose,
  onManageWithNia,
  onManageWithForm,
  onAcceptInvitation,
}: {
  invitations: PendingInvitation[];
  busy: boolean;
  onChoose: (intent: "manage" | "join" | "explore") => void;
  onManageWithNia: () => void;
  onManageWithForm: () => void;
  onAcceptInvitation: (token: string) => void;
}) {
  const c = useColors();
  const [step, setStep] = useState<Step>(invitations.length ? "join" : "choose");
  const option = (icon: IconName, title: string, body: string, onPress: () => void) => (
    <Pressable
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${body}`}
      style={{ flexDirection: "row", gap: 12, borderRadius: 14, borderWidth: 1, borderColor: c.brd2, backgroundColor: c.surf, padding: 16, opacity: busy ? 0.6 : 1 }}
    >
      <Feather name={icon} size={18} color={c.acc} style={{ marginTop: 2 }} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="heading">{title}</Text>
        <Text variant="small" color="tx2">{body}</Text>
      </View>
    </Pressable>
  );
  return (
    <Modal visible animationType="fade" onRequestClose={() => onChoose("explore")}>
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "center", padding: 24, gap: 20 }} showsVerticalScrollIndicator={false}>
          <View style={{ alignItems: "center", gap: 10 }}>
            <NiaMascot state="greeting" size={120} />
            <Text variant="display" style={{ textAlign: "center" }} accessibilityRole="header">Welcome to NexShift!</Text>
            <Text variant="body" color="tx2" style={{ textAlign: "center" }}>
              I’m Nia, your NexShift assistant. I’ll help you get everything set up.
            </Text>
          </View>

          {step === "choose" && (
            <View style={{ gap: 10 }}>
              <Text variant="small" weight="600">How will you use NexShift?</Text>
              {option("users", "Manage a team", "Create an organization and start managing employees and schedules.", () => setStep("manage"))}
              {option("log-in", "Join a team", "Join an existing organization with the invitation you were sent.", () => {
                onChoose("join");
                setStep("join");
              })}
              {option("compass", "Explore on my own", "Skip setup for now. I’ll be at the edge of the screen if you need me.", () => onChoose("explore"))}
            </View>
          )}

          {step === "manage" && (
            <View style={{ gap: 10 }}>
              <Text variant="small" color="tx2">Set up your organization with me, or use the setup form.</Text>
              <Button label="Set it up with Nia" onPress={onManageWithNia} disabled={busy} />
              <Button label="Use the setup form" variant="secondary" onPress={onManageWithForm} disabled={busy} />
              <Button label="Back" variant="ghost" size="sm" onPress={() => setStep("choose")} />
            </View>
          )}

          {step === "join" && (
            <View style={{ gap: 10 }}>
              {invitations.length ? (
                invitations.map((i) => (
                  <View key={i.id} style={{ borderRadius: 14, borderWidth: 1, borderColor: c.accBrd, backgroundColor: c.accBg, padding: 14, gap: 6 }}>
                    <Text variant="heading">{i.organization}</Text>
                    <Text variant="small" color="tx2">As {i.role} at {i.locations.join(", ")}</Text>
                    <Button label="Review and accept" size="sm" onPress={() => onAcceptInvitation(i.token)} />
                  </View>
                ))
              ) : (
                <Text variant="small" color="tx2">
                  Ask your manager or admin to invite this email address. The invitation arrives by email; open its link to join, and
                  I’ll show it here too.
                </Text>
              )}
              <Button label="Continue" variant="secondary" onPress={() => onChoose("join")} disabled={busy} />
              {!invitations.length && <Button label="Back" variant="ghost" size="sm" onPress={() => setStep("choose")} />}
            </View>
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}
