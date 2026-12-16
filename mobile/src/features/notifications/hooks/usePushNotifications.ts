import * as React from "react";
import { router, type Href } from "expo-router";
import * as Notifications from "expo-notifications";
import { useOrg } from "@/context/OrgContext";
import { askPushPermission, isForSignedInUser, onDeviceTokenChanged, pushPermission, registerThisDevice } from "../utils/push";

/** Where a notification may open: the tabs. Anything else from a payload is ignored. */
const TAP_ROUTES = ["/", "/schedule", "/requests", "/availability", "/me"];

/**
 * For the signed-in app: ask for permission once (iOS shows its prompt the
 * first time only), register this phone with the backend, and do so again
 * when its token changes. A tapped notification opens its screen, in its
 * organization; that includes the tap that launched the app.
 */
export function usePushNotifications() {
  const { orgs, isLoading, setActiveOrgId } = useOrg();

  React.useEffect(() => {
    void (async () => {
      let permission = await pushPermission();
      if (permission === "undetermined") permission = await askPushPermission();
      if (permission === "granted") await registerThisDevice();
    })().catch(() => {
      // No token (e.g. offline): the next launch tries again.
    });
    // A real rotation of the token. Never call registerThisDevice here: asking
    // the OS for the token fires this event again (a loop).
    const sub = Notifications.addPushTokenListener((device) => {
      void onDeviceTokenChanged(device).catch(() => undefined);
    });
    return () => sub.remove();
  }, []);

  const response = Notifications.useLastNotificationResponse();
  const handled = React.useRef<string | null>(null);
  React.useEffect(() => {
    // Wait for the org list, so the notification's org can be selected.
    if (!response || isLoading || response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const id = response.notification.request.identifier;
    if (handled.current === id) return;
    handled.current = id;

    const data = response.notification.request.content.data as { url?: unknown; orgId?: unknown } | undefined;
    // Someone else's notification (left from before a sign-out): don't act on it.
    if (!isForSignedInUser(data)) {
      void Notifications.clearLastNotificationResponseAsync();
      return;
    }
    if (typeof data?.orgId === "string" && orgs.some((o) => o.id === data.orgId)) setActiveOrgId(data.orgId);
    if (typeof data?.url === "string" && TAP_ROUTES.includes(data.url)) router.navigate(data.url as Href);
    void Notifications.clearLastNotificationResponseAsync();
  }, [response, isLoading, orgs, setActiveOrgId]);
}
