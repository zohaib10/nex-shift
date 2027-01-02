import { useCallback, useEffect, useRef, useState } from "react";
import { toSpokenSegments } from "../utils/spoken";
import { pickVoice, rankedVoices } from "../utils/voices";
import type { VoicePrefs } from "./useVoicePrefs";

/** The browser's speech recognition (Chrome, Edge, Safari): webkit-prefixed where it exists at all. */
interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/**
 * Push-to-talk and read-aloud with the browser's own speech services: no
 * audio is recorded or sent to NexShift (the browser may use its vendor's
 * speech service). Listening runs only between start() and the end of one
 * utterance, never in the background. Without support, `canListen` is false
 * and the text box is the way in.
 */
export function useSpeech(prefs: VoicePrefs) {
  const [canListen] = useState(() => recognitionCtor() !== null);
  const [canSpeak] = useState(() => typeof window !== "undefined" && "speechSynthesis" in window);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);
  // Voices can arrive after the page loads (Chrome fills them in on voiceschanged).
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() =>
    typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis.getVoices() : [],
  );
  const settings = useRef(prefs);
  useEffect(() => {
    settings.current = prefs;
  });
  useEffect(() => {
    if (!canSpeak) return;
    const load = () => setVoices(window.speechSynthesis.getVoices());
    window.speechSynthesis.addEventListener("voiceschanged", load);
    return () => window.speechSynthesis.removeEventListener("voiceschanged", load);
  }, [canSpeak]);
  const rec = useRef<Recognition | null>(null);
  // Which reading is current: a stopped or replaced one mustn't count as finished
  // (some browsers fire "end" on cancel), or a voice conversation would listen again.
  const reading = useRef(0);

  const stopListening = useCallback(() => {
    rec.current?.stop();
  }, []);

  /**
   * One utterance. `onFinal` gets the words; `onNothing` runs when it ended
   * without any (silence, an error, stopped): voice conversations end there.
   */
  const listen = useCallback((onFinal: (text: string) => void, onNothing?: () => void) => {
    const Ctor = recognitionCtor();
    if (!Ctor) return;
    reading.current++;
    window.speechSynthesis?.cancel();
    setSpeaking(false);
    rec.current?.abort();
    const r = new Ctor();
    r.lang = navigator.language || "en-US";
    r.interimResults = true;
    r.continuous = false;
    let finalText = "";
    r.onresult = (e) => {
      let live = "";
      for (let i = 0; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) finalText += res[0].transcript;
        else live += res[0].transcript;
      }
      setInterim(finalText + live);
    };
    r.onerror = (e) => {
      // Silence just ends the voice conversation (that's how it stops); not an error.
      if (e.error === "no-speech" || e.error === "aborted") return;
      setError(
        e.error === "not-allowed" || e.error === "service-not-allowed"
          ? "Microphone access is blocked. Allow it in your browser, or type instead."
          : "Voice input isn’t working right now. Type instead.",
      );
    };
    r.onend = () => {
      setListening(false);
      setInterim("");
      rec.current = null;
      if (finalText.trim()) onFinal(finalText.trim());
      else onNothing?.();
    };
    setError(null);
    setInterim("");
    rec.current = r;
    setListening(true);
    r.start();
  }, []);

  /**
   * Reads one of Nia's replies aloud: formatted for speech (utils/spoken.ts),
   * in short segments queued back to back, in the saved voice, speed and
   * pitch. Anything already playing stops first, so voices never overlap.
   * `onDone` runs when the whole reply finishes on its own (not when stopped).
   */
  const speak = useCallback(
    (text: string, onDone?: () => void) => {
      const segments = toSpokenSegments(text);
      if (!canSpeak || !segments.length) {
        onDone?.();
        return;
      }
      const id = ++reading.current;
      const synth = window.speechSynthesis;
      synth.cancel();
      const { voiceURI, rate, pitch } = settings.current;
      const voice = pickVoice(synth.getVoices(), voiceURI);
      const last = segments.length - 1;
      setSpeaking(true);
      segments.forEach((segment, i) => {
        const u = new SpeechSynthesisUtterance(segment);
        if (voice) u.voice = voice;
        u.lang = voice?.lang ?? "en-US";
        u.rate = rate;
        u.pitch = pitch;
        u.volume = 1;
        u.onend = () => {
          if (id !== reading.current || i !== last) return;
          setSpeaking(false);
          onDone?.();
        };
        u.onerror = (e) => {
          if (id !== reading.current) return;
          // A cancel (another reply, Stop) isn't a failure.
          if (e.error === "interrupted" || e.error === "canceled") return;
          reading.current++;
          synth.cancel();
          setSpeaking(false);
        };
        synth.speak(u);
      });
    },
    [canSpeak],
  );

  /** Stop listening and talking at once (closing the panel, signing out). */
  const stopAll = useCallback(() => {
    reading.current++;
    rec.current?.abort();
    rec.current = null;
    if (typeof window !== "undefined") window.speechSynthesis?.cancel();
    setListening(false);
    setSpeaking(false);
    setInterim("");
  }, []);

  useEffect(() => stopAll, [stopAll]);

  return {
    canListen,
    canSpeak,
    listening,
    speaking,
    interim,
    error,
    /** English voices worth offering here, best first. */
    voices: rankedVoices(voices),
    listen,
    stopListening,
    speak,
    stopAll,
  };
}
