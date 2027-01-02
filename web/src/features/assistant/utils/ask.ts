/**
 * Lets another page hand Nia a question (the Analytics page's "Ask Nia"):
 * the assistant opens and sends it as a typed message, so the answer comes
 * as text. Never starts the microphone or reads anything aloud.
 */
const EVENT = "nia:ask";

export function askNia(message: string) {
  window.dispatchEvent(new CustomEvent<string>(EVENT, { detail: message }));
}

export function onAskNia(handler: (message: string) => void): () => void {
  const listener = (e: Event) => handler((e as CustomEvent<string>).detail);
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
}
