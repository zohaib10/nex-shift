/**
 * How Nia sounds. She always reads answers aloud, in the best voice this
 * browser has (utils/voices.ts). There are no voice settings for now, so
 * these are fixed; a settings screen can save its own values later.
 */
export interface VoicePrefs {
  /** A specific voice; null = the best one available. */
  voiceURI: string | null;
  rate: number;
  pitch: number;
}

export const DEFAULT_VOICE_PREFS: VoicePrefs = { voiceURI: null, rate: 0.95, pitch: 1.05 };
