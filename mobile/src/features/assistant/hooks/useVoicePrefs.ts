/**
 * How Nia sounds on this phone (web: hooks/useVoicePrefs.ts). She always
 * reads answers aloud, in the best voice the phone has (utils/voices.ts).
 * There are no voice settings for now, so these are fixed.
 */
export interface VoicePrefs {
  /** A specific voice (expo-speech identifier); null = the best available. */
  voiceId: string | null;
  rate: number;
  pitch: number;
}

export const DEFAULT_VOICE_PREFS: VoicePrefs = { voiceId: null, rate: 0.95, pitch: 1.05 };
