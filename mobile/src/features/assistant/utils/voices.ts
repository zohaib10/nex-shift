import type { Voice } from "expo-speech";

/**
 * Choosing Nia's voice from the phone's own (expo-speech
 * getAvailableVoicesAsync). Platform-specific, like the web's
 * utils/voices.ts but for native voices: iOS's Enhanced / Premium voices
 * first (downloadable in Settings › Accessibility › Spoken Content), then
 * known warm US English female voices, then any US English voice, then any
 * English one. Android lists voices by locale code; its network voices
 * usually sound better. Novelty voices are never picked.
 */
const FRIENDLY = ["samantha", "ava", "zoe", "allison", "susan", "nicky", "joelle", "evan", "female"];
const NOVELTY = [
  "albert", "bad news", "bahh", "bells", "boing", "bubbles", "cellos", "good news", "jester",
  "organ", "superstar", "trinoids", "whisper", "wobble", "zarvox", "junior", "ralph", "fred",
  "grandma", "grandpa", "rocko", "shelley", "flo", "eddy", "reed", "sandy",
];

export function voiceScore(v: Voice): number {
  const name = v.name.toLowerCase();
  const id = v.identifier.toLowerCase();
  const lang = v.language.toLowerCase().replace("_", "-");
  if (!lang.startsWith("en") || NOVELTY.some((n) => name.includes(n))) return -1;
  let score = 0;
  if (lang === "en-us") score += 40;
  else if (lang === "en-gb" || lang === "en-ca" || lang === "en-au") score += 15;
  if (v.quality === "Enhanced" || /premium|enhanced|neural/.test(id)) score += 50;
  if (FRIENDLY.some((f) => name.includes(f))) score += 30;
  if (id.includes("network")) score += 10;
  if (id.includes("compact")) score -= 20;
  return score;
}

/** English voices worth offering, best first. */
export function rankedVoices(voices: Voice[]): Voice[] {
  return voices
    .map((v) => ({ v, s: voiceScore(v) }))
    .filter((x) => x.s >= 0)
    .sort((a, b) => b.s - a.s || a.v.name.localeCompare(b.v.name))
    .map((x) => x.v);
}

/** The saved voice if it's still on this phone, else the best one; null leaves the system's choice. */
export function pickVoice(voices: Voice[], savedId: string | null): Voice | null {
  return (savedId ? voices.find((v) => v.identifier === savedId) : undefined) ?? rankedVoices(voices)[0] ?? null;
}
