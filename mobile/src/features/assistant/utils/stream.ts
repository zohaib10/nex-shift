import { fetch } from "expo/fetch";
import { API_URL } from "@/lib/env";
import { apiHeaders } from "@/lib/api";
import type { StreamEvent } from "../types";

// Same contract as web/src/features/assistant/utils/stream.ts. React Native's
// own fetch can't read a response as it streams; expo/fetch can, on iOS and
// Android alike.

/** A failed assistant call, with the backend's code ("AI_BUSY") when it sent one. */
export class AssistantError extends Error {
  constructor(message: string, readonly code?: string, readonly status?: number) {
    super(message);
  }
}

const FALLBACK = "The assistant couldn’t answer just now. Please try again.";

/**
 * POST /ai/chat/stream: one JSON event per line, handed to `onEvent` as it
 * arrives. Aborting only stops listening: the backend still finishes and
 * saves the answer.
 */
export async function streamChat(
  body: { message: string; conversationId?: string; orgId?: string; locationId?: string; screen?: string; voice?: boolean },
  onEvent: (e: StreamEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  let res: Awaited<ReturnType<typeof fetch>>;
  try {
    res = await fetch(`${API_URL}/ai/chat/stream`, {
      method: "POST",
      headers: { ...(await apiHeaders()), "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
  } catch (e) {
    if (signal?.aborted) throw e;
    throw new AssistantError("Can't reach the server. Check your connection.");
  }
  if (!res.ok || !res.body) {
    let data: { code?: string; message?: string | string[] } = {};
    try {
      data = (await res.json()) as typeof data;
    } catch {}
    const message = Array.isArray(data.message) ? data.message[0] : data.message;
    throw new AssistantError(message || FALLBACK, data.code, res.status);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let newline: number;
    while ((newline = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, newline).trim();
      buffer = buffer.slice(newline + 1);
      if (line) onEvent(JSON.parse(line) as StreamEvent);
    }
  }
  const rest = buffer.trim();
  if (rest) onEvent(JSON.parse(rest) as StreamEvent);
}

/** A message a person can act on, from an axios or stream error. Never provider details. */
export function errorMessage(e: unknown): string {
  if (e instanceof AssistantError) return e.message;
  const err = e as { response?: { data?: { message?: string | string[] } } } | null;
  if (err && typeof err === "object" && "isAxiosError" in err && !err.response) {
    return "Can't reach the server. Check your connection.";
  }
  const message = Array.isArray(err?.response?.data?.message) ? err?.response?.data?.message[0] : err?.response?.data?.message;
  return message || FALLBACK;
}
