/**
 * Choosing Nia's voice from what this browser has (speechSynthesis.getVoices).
 * Voices differ by browser and OS, so nothing is assumed: voices are scored,
 * and the person's saved pick wins when it's still there. Natural / neural /
 * enhanced voices first (Edge's "Online (Natural)", Safari's premium and
 * enhanced voices), then known warm US English female voices, then any US
 * English voice, then any English one. Novelty voices are never picked.
 */

/** Warm, clear US English female voices on common platforms. */
const FRIENDLY = [
  "aria", "jenny", "ava", "emma", "michelle", "samantha", "allison", "susan",
  "zoe", "nicky", "joanna", "google us english", "female",
];
const QUALITY = ["natural", "neural", "enhanced", "premium", "online"];
/** macOS's fun voices and other robotic ones: never Nia. */
const NOVELTY = [
  "albert", "bad news", "bahh", "bells", "boing", "bubbles", "cellos", "good news", "jester",
  "organ", "superstar", "trinoids", "whisper", "wobble", "zarvox", "junior", "ralph", "fred",
  "grandma", "grandpa", "rocko", "shelley", "flo", "eddy", "reed", "sandy",
];

export function isNovelty(v: Pick<SpeechSynthesisVoice, "name">) {
  const name = v.name.toLowerCase();
  return NOVELTY.some((n) => name.includes(n));
}

export function voiceScore(v: SpeechSynthesisVoice): number {
  const name = v.name.toLowerCase();
  const lang = v.lang.toLowerCase().replace("_", "-");
  if (!lang.startsWith("en") || isNovelty(v)) return -1;
  let score = 0;
  if (lang === "en-us") score += 40;
  else if (lang === "en-gb" || lang === "en-ca" || lang === "en-au") score += 15;
  if (QUALITY.some((q) => name.includes(q))) score += 50;
  if (FRIENDLY.some((f) => name.includes(f))) score += 30;
  if (name.includes("compact")) score -= 20;
  // Remote voices (Chrome's Google ones, Edge's online ones) usually sound better.
  if (!v.localService) score += 5;
  return score;
}

/** English voices worth offering, best first. */
export function rankedVoices(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice[] {
  return voices
    .map((v) => ({ v, s: voiceScore(v) }))
    .filter((x) => x.s >= 0)
    .sort((a, b) => b.s - a.s || a.v.name.localeCompare(b.v.name))
    .map((x) => x.v);
}

/** The saved voice if it's still available, else the best one here; null leaves the browser's choice. */
export function pickVoice(voices: SpeechSynthesisVoice[], savedURI: string | null): SpeechSynthesisVoice | null {
  const saved = savedURI ? voices.find((v) => v.voiceURI === savedURI) : undefined;
  return saved ?? rankedVoices(voices)[0] ?? null;
}
