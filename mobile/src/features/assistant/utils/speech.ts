import { requireOptionalNativeModule } from "expo";

/**
 * Speech on the phone, without paid services: the platform's own speech
 * recognition (expo-speech-recognition: Apple's Speech framework, Android's
 * SpeechRecognizer, which may use Google's service) and text-to-speech
 * (expo-speech). Both are native modules: a development or store build made
 * before they were added doesn't have them, so they're looked up first and
 * loaded only when present; without them the text box still works.
 * No audio is saved (recordingOptions.persist stays off).
 */
export const canRecognize = requireOptionalNativeModule("ExpoSpeechRecognition") !== null;
export const canSpeak = requireOptionalNativeModule("ExpoSpeech") !== null;

export async function recognitionModule() {
  if (!canRecognize) return null;
  return (await import("expo-speech-recognition")).ExpoSpeechRecognitionModule;
}

export async function speechModule() {
  if (!canSpeak) return null;
  return await import("expo-speech");
}
