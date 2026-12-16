import { usePushNotifications } from "../hooks/usePushNotifications";

/** Runs push registration and tap handling for the signed-in app; renders nothing. Must sit inside OrgProvider. */
export function PushNotifications() {
  usePushNotifications();
  return null;
}
