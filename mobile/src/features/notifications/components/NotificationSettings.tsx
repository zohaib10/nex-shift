import * as React from "react";
import { AppState, Linking, Switch } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useOrg } from "@/context/OrgContext";
import { dashboardKind } from "@/lib/roles";
import { PUSH_CATEGORY_INFO, type PushCategory } from "@/lib/preferences";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { MenuCard } from "@/components/ui/MenuCard";
import { MenuRow } from "@/components/ui/MenuRow";
import { Screen } from "@/components/ui/Screen";
import { ErrorText, SectionTitle } from "@/components/ui/States";
import { Text } from "@/components/ui/Text";
import { useColors } from "@/theme/useColors";
import { useMutedPushCategories } from "../hooks/useNotificationSettings";
import { askPushPermission, pushPermission, registerThisDevice, type PushPermission } from "../utils/push";

const ICONS: Record<PushCategory, React.ComponentProps<typeof Feather>["name"]> = { schedule: "calendar", requests: "repeat", manager: "bell" };

/**
 * Me → Notifications: whether this phone may show them (with a way to turn
 * them on), and which kinds the person wants, saved on them so every phone
 * follows. Manager alerts show only to people who manage somewhere. Emails
 * are unaffected. Changing a switch never registers the phone again; only
 * turning notifications on here does, once.
 */
export function NotificationSettings() {
  const c = useColors();
  const { orgs } = useOrg();
  const { ready, isMuted, setMuted, error } = useMutedPushCategories();
  const [permission, setPermission] = React.useState<PushPermission | null>(null);
  const managesSomewhere = orgs.some((o) => dashboardKind(o) !== "staff");

  // Check again on return from the Settings app.
  React.useEffect(() => {
    const check = () => void pushPermission().then(setPermission);
    check();
    const sub = AppState.addEventListener("change", (s) => s === "active" && check());
    return () => sub.remove();
  }, []);

  async function turnOn() {
    if (permission === "denied") {
      await Linking.openSettings();
      return;
    }
    const next = await askPushPermission();
    setPermission(next);
    if (next === "granted") await registerThisDevice().catch(() => undefined);
  }

  const row = (cat: PushCategory) => (
    <MenuRow
      key={cat}
      icon={ICONS[cat]}
      label={PUSH_CATEGORY_INFO[cat].label}
      hint={PUSH_CATEGORY_INFO[cat].hint}
      right={
        <Switch
          value={ready && !isMuted(cat)}
          onValueChange={(on) => setMuted(cat, !on)}
          disabled={!ready}
          trackColor={{ true: c.acc, false: c.brd2 }}
          accessibilityLabel={PUSH_CATEGORY_INFO[cat].label}
        />
      }
    />
  );

  return (
    <Screen>
      <Text color="tx2">Choose which push notifications you receive from NexShift. Emails aren&apos;t affected.</Text>
      {permission && permission !== "granted" && (
        <Card style={{ gap: 8, borderColor: c.amber }}>
          <Text weight="600">{permission === "unavailable" ? "Not available here" : "Notifications are off on this phone"}</Text>
          <Text variant="small" color="tx2">
            {permission === "unavailable"
              ? "Push notifications need a real phone; simulators can't receive them."
              : permission === "denied"
                ? "Turn them on for NexShift in Settings to hear about schedule changes and requests."
                : "Turn them on to hear about schedule changes and requests."}
          </Text>
          {permission !== "unavailable" && (
            <Button size="sm" label={permission === "denied" ? "Open Settings" : "Turn on notifications"} onPress={turnOn} style={{ alignSelf: "flex-start" }} />
          )}
        </Card>
      )}

      <SectionTitle title="Personal notifications" />
      <MenuCard>
        {row("schedule")}
        {row("requests")}
      </MenuCard>

      {managesSomewhere && (
        <>
          <SectionTitle title="Management notifications" />
          <MenuCard>{row("manager")}</MenuCard>
        </>
      )}

      <ErrorText message={error ? "Couldn't save that change, so it was undone. Check your connection and try again." : null} />
      <Text variant="caption" color="tx3">Your choices are saved automatically and apply on every phone you sign in on.</Text>
    </Screen>
  );
}
