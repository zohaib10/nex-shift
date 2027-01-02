import { useCallback, useEffect, useRef, useState } from "react";
import type { Voice } from "expo-speech";
import { toSpokenSegments } from "../utils/spoken";
import { pickVoice, rankedVoices } from "../utils/voices";
import type { VoicePrefs } from "./useVoicePrefs";
import { canRecognize, canSpeak, recognitionModule, speechModule } from "../utils/speech";

type Subscription = { remove: () => void };

/**
 * Push-to-talk and read-aloud (see utils/speech.ts). Listening starts only
 * when the person taps, stops after one utterance (or when they tap again),
 * and never runs in the background. Everything stops when the component
 * using it unmounts, which includes signing out.
 */
export function useVoice(prefs: VoicePrefs) {
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);
  const subs = useRef<Subscription[]>([]);
  const [voices, setVoices] = useState<Voice[]>([]);
  const settings = useRef(prefs);
  // Which reading is current: a stopped or replaced one mustn't count as finished.
  const reading = useRef(0);
  // Which listen is current: one replaced or stopped while it was starting
  // mustn't start anyway, and each reports its words at most once.
  const session = useRef(0);
  useEffect(() => {
    settings.current = prefs;
  });
  useEffect(() => {
    let live = true;
    const load = async (retry: boolean) => {
      const speech = await speechModule();
      const list = (await speech?.getAvailableVoicesAsync()) ?? [];
      if (!live) return;
      setVoices(list);
      // iOS can return an empty list on the first call.
      if (!list.length && retry) setTimeout(() => void load(false), 800);
    };
    void load(true);
    return () => {
      live = false;
    };
  }, []);

  const clearSubs = () => {
    subs.current.forEach((s) => s.remove());
    subs.current = [];
  };

  const stopSpeaking = useCallback(async () => {
    reading.current++;
    const speech = await speechModule();
    await speech?.stop();
    setSpeaking(false);
  }, []);

  /** One utterance. `onNothing` runs when it ended without words: voice conversations end there. */
  const listen = useCallback(
    async (onFinal: (text: string) => void, onNothing?: () => void) => {
      const id = ++session.current;
      const rec = await recognitionModule();
      if (!rec) return onNothing?.();
      await stopSpeaking();
      if (id !== session.current) return;
      setError(null);
      const permission = await rec.requestPermissionsAsync();
      if (id !== session.current) return;
      if (!permission.granted) {
        setError("Microphone access is off. Turn it on in Settings, or type instead.");
        return onNothing?.();
      }
      clearSubs();
      let finalText = "";
      let ended = false;
      subs.current = [
        rec.addListener("result", (e) => {
          if (id !== session.current) return;
          const text = e.results[0]?.transcript ?? "";
          if (e.isFinal) finalText = text;
          setInterim(text);
        }),
        rec.addListener("error", (e) => {
          // Silence just ends the voice conversation (that's how it stops); not an error.
          if (e.error === "aborted" || e.error === "no-speech" || e.error === "speech-timeout") return;
          setError(
            e.error === "not-allowed" || e.error === "service-not-allowed"
              ? "Speech recognition is off. Turn it on in Settings, or type instead."
              : "Voice isn’t working right now. Type instead.",
          );
        }),
        rec.addListener("end", () => {
          if (ended || id !== session.current) return;
          ended = true;
          clearSubs();
          setListening(false);
          setInterim("");
          if (finalText.trim()) onFinal(finalText.trim());
          else onNothing?.();
        }),
      ];
      setListening(true);
      rec.start({ lang: "en-US", interimResults: true, continuous: false });
    },
    [stopSpeaking],
  );

  const stopListening = useCallback(async () => {
    (await recognitionModule())?.stop();
  }, []);

  /**
   * Reads one of Nia's replies aloud: formatted for speech (utils/spoken.ts),
   * in short segments queued back to back, in the saved voice, speed and
   * pitch. Anything playing stops first, so voices never overlap. `onDone`
   * runs when the whole reply finishes on its own (not when stopped).
   */
  const speak = useCallback(async (text: string, onDone?: () => void) => {
    const speech = await speechModule();
    const segments = toSpokenSegments(text);
    if (!speech || !segments.length) return onDone?.();
    const id = ++reading.current;
    await speech.stop();
    if (id !== reading.current) return;
    const { voiceId, rate, pitch } = settings.current;
    const voice = pickVoice(await speech.getAvailableVoicesAsync(), voiceId);
    const last = segments.length - 1;
    setSpeaking(true);
    segments.forEach((segment, i) =>
      speech.speak(segment, {
        ...(voice ? { voice: voice.identifier, language: voice.language } : { language: "en-US" }),
        rate,
        pitch,
        volume: 1,
        onDone: () => {
          if (id !== reading.current || i !== last) return;
          setSpeaking(false);
          onDone?.();
        },
        onStopped: () => {
          if (id === reading.current) setSpeaking(false);
        },
        onError: () => {
          if (id !== reading.current) return;
          reading.current++;
          void speech.stop();
          setSpeaking(false);
        },
      }),
    );
  }, []);

  /** Stop listening and talking at once. */
  const stopAll = useCallback(async () => {
    reading.current++;
    session.current++;
    clearSubs();
    (await recognitionModule())?.abort();
    (await speechModule())?.stop();
    setListening(false);
    setSpeaking(false);
    setInterim("");
  }, []);

  useEffect(
    () => () => {
      void stopAll();
    },
    [stopAll],
  );

  return {
    /** English voices worth offering on this phone, best first. */
    voices: rankedVoices(voices),
    canListen: canRecognize,
    canSpeak, listening, speaking, interim, error, listen, stopListening, speak, stopSpeaking, stopAll };
}
