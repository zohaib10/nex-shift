import * as React from "react";
import { AppState, Linking, Switch, View } from "react-native";
import { useOrg } from "@/context/OrgContext";
import { dashboardKind } from "@/lib/roles";
import { PUSH_CATEGORIES, PUSH_CATEGORY_INFO } from "@/lib/preferences";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { SectionTitle } from "@/components/ui/States";
import { Text } from "@/components/ui/Text";
import { useColors } from "@/theme/useColors";
import { useMutedPushCategories } from "../hooks/useNotificationSettings";
import { askPushPermission, pushPermission, registerThisDevice, type PushPermission } from "../utils/push";

/**
 * Me → Notifications: whether this phone may show them (with a way to turn
 * them on), and which kinds the person wants, on every phone. Manager alerts
 * show only to people who manage somewhere. Emails are unaffected.
 */
export function NotificationSettings() {
  const c = useColors();
  const { orgs } = useOrg();
  const { ready, isMuted, setMuted } = useMutedPushCategories();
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

  const categories = PUSH_CATEGORIES.filter((cat) => !PUSH_CATEGORY_INFO[cat].managersOnly || managesSomewhere);

  return (
    <>
      <SectionTitle title="Notifications" hint="On this phone and any other you sign in on" />
      {permission && permission !== "granted" && (
        <Card style={{ gap: 8 }}>
          <Text weight="600">{permission === "unavailable" ? "Not available here" : "Notifications are off"}</Text>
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
      <Card padded={false}>
        {categories.map((cat, i) => (
          <View key={cat} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderTopWidth: i ? 1 : 0, borderTopColor: c.brd }}>
            <View style={{ flex: 1 }}>
              <Text weight="500">{PUSH_CATEGORY_INFO[cat].label}</Text>
              <Text variant="caption" color="tx2">{PUSH_CATEGORY_INFO[cat].hint}</Text>
            </View>
            <Switch
              value={ready && !isMuted(cat)}
              onValueChange={(on) => setMuted(cat, !on)}
              disabled={!ready}
              trackColor={{ true: c.acc, false: c.brd2 }}
              accessibilityLabel={PUSH_CATEGORY_INFO[cat].label}
            />
          </View>
        ))}
      </Card>
    </>
  );
}
