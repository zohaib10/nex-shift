import { apiHeaders } from "@/lib/api";
import type { StreamEvent } from "../types";

/** A failed assistant call, with the backend's code ("AI_BUSY") when it sent one. */
export class AssistantError extends Error {
  constructor(message: string, readonly code?: string, readonly status?: number) {
    super(message);
  }
}

const FALLBACK = "The assistant couldn’t answer just now. Please try again.";

/**
 * POST /ai/chat/stream: one JSON event per line, handed to `onEvent` as it
 * arrives. Resolves when the stream ends. Errors before the stream starts
 * are ordinary HTTP errors; later ones arrive as an `error` event. Aborting
 * only stops listening: the backend still finishes and saves the answer.
 */
export async function streamChat(
  body: { message: string; conversationId?: string; orgId?: string; locationId?: string; screen?: string; voice?: boolean },
  onEvent: (e: StreamEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/ai/chat/stream`, {
    method: "POST",
    headers: { ...(await apiHeaders()), "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok || !res.body) {
    let data: { code?: string; message?: string | string[] } = {};
    try {
      data = await res.json();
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
  const data = (e as { response?: { data?: { message?: string | string[] } } })?.response?.data;
  const message = Array.isArray(data?.message) ? data?.message[0] : data?.message;
  return message || FALLBACK;
}
