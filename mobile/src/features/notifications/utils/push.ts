import { Platform } from "react-native";
import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import api from "@/lib/api";

/**
 * Push notifications through Expo: the app gets an Expo push token for this
 * phone and hands it to the backend (PUT /auth/me/push-devices), which sends
 * through Expo's service; Expo delivers with the APNs key (iOS) or FCM
 * credentials (Android) stored in EAS. Nothing here differs by platform
 * except Android's notification channel, so adding FCM needs no code change.
 */

/** Android groups notifications into channels; the backend sends to this one. */
export const ANDROID_CHANNEL = "default";

/** Who is signed in on this phone; pushes carry the id of the person they're for. */
let signedInUserId: string | null = null;
export function setPushUser(userId: string | null) {
  signedInUserId = userId;
}

/** Whether a notification is for whoever is signed in now (older payloads without a userId count as yes). */
export function isForSignedInUser(data: unknown): boolean {
  const userId = (data as { userId?: unknown } | undefined)?.userId;
  return signedInUserId !== null && (typeof userId !== "string" || userId === signedInUserId);
}

/**
 * While the app is open, show the banner (and list it), with sound, but only
 * if it's for the person signed in: never someone else's, or anyone's while
 * signed out.
 */
export function configureNotifications() {
  Notifications.setNotificationHandler({
    handleNotification: (n) => {
      const show = isForSignedInUser(n.request.content.data);
      return Promise.resolve({ shouldShowBanner: show, shouldShowList: show, shouldPlaySound: show, shouldSetBadge: false });
    },
  });
  if (Platform.OS === "android") {
    void Notifications.setNotificationChannelAsync(ANDROID_CHANNEL, {
      name: "NexShift",
      importance: AndroidImportance.HIGH,
    });
  }
}

export type PushPermission = "granted" | "denied" | "undetermined" | "unavailable";

/** "unavailable": a simulator or emulator, which can't get a push token. */
export async function pushPermission(): Promise<PushPermission> {
  if (!Device.isDevice) return "unavailable";
  const { status } = await Notifications.getPermissionsAsync();
  return status;
}

/** Shows the system prompt the first time; afterwards iOS answers from Settings. */
export async function askPushPermission(): Promise<PushPermission> {
  if (!Device.isDevice) return "unavailable";
  const { status } = await Notifications.requestPermissionsAsync();
  return status;
}

/** The Expo token registered for the signed-in person, so sign-out can remove it. */
let currentToken: string | null = null;
/**
 * The device token (Apple's / Google's) whose Expo token is registered, or
 * being registered, so the same one is never sent twice. Asking iOS for the
 * token also fires the token-changed event (expo-notifications sends it on
 * every registration), so without this the listener and the request would
 * set each other off in a loop.
 */
let registeredDeviceToken: string | null = null;
/** True while asking the OS for the device token; the event it fires meanwhile is ours, not a change. */
let fetchingDeviceToken = false;

const projectId = () => (Constants.expoConfig?.extra?.eas as { projectId?: string } | undefined)?.projectId;

/** Get this phone's token and register it for the signed-in person. Quietly does nothing without permission. */
export async function registerThisDevice(): Promise<void> {
  if (fetchingDeviceToken || (await pushPermission()) !== "granted") return;
  fetchingDeviceToken = true;
  let device: Notifications.DevicePushToken;
  try {
    device = await Notifications.getDevicePushTokenAsync();
  } finally {
    fetchingDeviceToken = false;
  }
  await registerDeviceToken(device);
}

/**
 * For addPushTokenListener: the OS gave the app a token. Registers it only
 * if it's new (a real rotation), never by asking the OS again.
 */
export async function onDeviceTokenChanged(device: Notifications.DevicePushToken): Promise<void> {
  if (fetchingDeviceToken) return;
  await registerDeviceToken(device);
}

/** Turn a device token into the Expo token and register that, once per device token. */
async function registerDeviceToken(device: Notifications.DevicePushToken): Promise<void> {
  const key = String(device.data);
  if (key === registeredDeviceToken) return;
  registeredDeviceToken = key; // claimed now, so a second call for it is skipped
  try {
    // Passing the device token stops expo-notifications asking the OS again.
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId: projectId(), devicePushToken: device });
    await registerToken(token);
  } catch (e) {
    registeredDeviceToken = null; // let the next launch or token change try again
    throw e;
  }
}

async function registerToken(token: string): Promise<void> {
  await api.put("/auth/me/push-devices", { token, platform: Platform.OS === "android" ? "android" : "ios" });
  currentToken = token;
}

/**
 * Ask the backend to stop pushes, while the session still works: to this
 * phone, or (`everywhere`) to all of the person's phones, for a sign-out that
 * ends every session. Best effort and quick: never blocks signing out.
 */
export async function unregisterDevices({ everywhere = false }: { everywhere?: boolean } = {}): Promise<void> {
  const token = currentToken;
  if (!everywhere && !token) return;
  try {
    await api.delete("/auth/me/push-devices", { data: everywhere ? { everywhere: true } : { token }, timeout: 5000 });
  } catch {
    // The session may already be gone; stopPushOnThisPhone covers this phone.
  }
}

/**
 * Signed out, for whatever reason (including a session that expired or was
 * ended elsewhere, when the backend can't be asked any more): unregister
 * this app from Apple's / Google's push service, so nothing more reaches this
 * phone. Expo then reports the token as unregistered and the backend drops
 * it. The next sign-in registers again (registerThisDevice).
 */
export async function stopPushOnThisPhone(): Promise<void> {
  currentToken = null;
  registeredDeviceToken = null; // the next sign-in registers again
  setPushUser(null);
  if (!Device.isDevice) return;
  try {
    await Notifications.unregisterForNotificationsAsync();
  } catch {
    // Nothing more to do: the backend still drops the token once Expo reports it dead.
  }
}
