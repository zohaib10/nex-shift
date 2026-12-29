/** Most messages loaded from a conversation for the model (5 exchanges). */
export const HISTORY_MAX_MESSAGES = 10;

/** Most characters of history sent to the model (roughly 3k tokens). */
export const HISTORY_MAX_CHARS = 12_000;

export interface HistoryMessage {
  role: 'user' | 'assistant';
  content: string;
}

/**
 * The recent history the model gets, oldest first, from messages loaded
 * newest first. Keeps whole messages from the newest back until the next one
 * would pass `maxChars`, and starts on a user message so the model never
 * sees an answer without its question. The full history stays in the
 * database; this only bounds what's sent.
 */
export function boundHistory(
  newestFirst: HistoryMessage[],
  maxChars = HISTORY_MAX_CHARS,
): HistoryMessage[] {
  const kept: HistoryMessage[] = [];
  let total = 0;
  for (const m of newestFirst) {
    if (total + m.content.length > maxChars) break;
    total += m.content.length;
    kept.push({ role: m.role, content: m.content });
  }
  kept.reverse();
  const firstUser = kept.findIndex((m) => m.role === 'user');
  return firstUser === -1 ? [] : kept.slice(firstUser);
}
