/**
 * Expo's push service (https://exp.host/--/api/v2/push). The app registers
 * an Expo push token per phone; Expo delivers to Apple (APNs) and Google
 * (FCM) with the credentials stored in EAS, so the backend holds no Apple or
 * Google keys. With "Enhanced Security for Push Notifications" on, every
 * request must carry EXPO_ACCESS_TOKEN.
 */

const SEND_URL = 'https://exp.host/--/api/v2/push/send';
const RECEIPTS_URL = 'https://exp.host/--/api/v2/push/getReceipts';
/** Expo's limits per request. */
export const SEND_BATCH = 100;
export const RECEIPTS_BATCH = 1000;
const TIMEOUT_MS = 15_000;

export interface ExpoPushMessage {
  to: string;
  title: string;
  body: string;
  /** Read by the app when the notification is tapped. */
  data: Record<string, string>;
  sound: 'default';
  /** Android: the channel the app creates (see mobile notifications setup). */
  channelId: 'default';
  priority: 'high';
}

/** One per message, in order: accepted by Expo (with an id for its receipt) or refused. */
export type ExpoTicket =
  | { status: 'ok'; id: string }
  | { status: 'error'; message: string; details?: { error?: string } };

/** Whether Apple / Google took it, looked up later by ticket id. */
export type ExpoReceipt =
  | { status: 'ok' }
  | { status: 'error'; message: string; details?: { error?: string } };

export class ExpoPushClient {
  constructor(private accessToken: string | undefined) {}

  async send(messages: ExpoPushMessage[]): Promise<ExpoTicket[]> {
    const body = await this.post<{ data?: ExpoTicket[] }>(SEND_URL, messages);
    return body.data ?? [];
  }

  async receipts(ids: string[]): Promise<Record<string, ExpoReceipt>> {
    const body = await this.post<{ data?: Record<string, ExpoReceipt> }>(
      RECEIPTS_URL,
      { ids },
    );
    return body.data ?? {};
  }

  private async post<T>(url: string, payload: unknown): Promise<T> {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...(this.accessToken
          ? { Authorization: `Bearer ${this.accessToken}` }
          : {}),
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) {
      // Expo explains in `errors`; only its codes go in the message, never the request.
      const text = await res.text().catch(() => '');
      const code = /"code"\s*:\s*"([A-Z_]+)"/.exec(text)?.[1];
      throw new Error(`Expo push ${res.status}${code ? ` ${code}` : ''}`);
    }
    return (await res.json()) as T;
  }
}
