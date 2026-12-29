import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";

// Same as web/src/features/assistant/hooks/useVoiceConversation.ts, except it
// ends when the app goes to the background (the web: when the tab is hidden).

interface Speech {
  listen: (onFinal: (text: string) => void, onNothing?: () => void) => Promise<void>;
  speak: (text: string, onDone?: () => void) => Promise<void>;
  stopAll: () => Promise<void>;
}

/**
 * Hands-free voice conversation: one tap starts it, then Nia listens, the
 * words are sent, she reads the answer aloud and listens again, until the
 * person ends it. It also ends on silence, on a failed answer, when the app
 * goes to the background and when the chat or Nia closes: never background
 * listening. Interrupting stops her reading and listens.
 */
export function useVoiceConversation(speech: Speech, send: (text: string) => Promise<boolean>) {
  const [active, setActive] = useState(false);
  const live = useRef(false);
  const api = useRef({ speech, send });
  useEffect(() => {
    api.current = { speech, send };
  });

  const end = useCallback(() => {
    live.current = false;
    setActive(false);
    void api.current.speech.stopAll();
  }, []);

  const listenTurn = useCallback(() => {
    if (!live.current) return;
    void api.current.speech.listen(
      (text) => {
        void api.current.send(text).then((ok) => {
          if (!ok) end();
        });
      },
      end,
    );
  }, [end]);

  const start = useCallback(() => {
    live.current = true;
    setActive(true);
    listenTurn();
  }, [listenTurn]);

  /** An answer arrived: read it, then listen for the reply. */
  const answered = useCallback(
    (text: string) => {
      if (!live.current) return false;
      void api.current.speech.speak(text, listenTurn);
      return true;
    },
    [listenTurn],
  );

  /** Cut Nia off and talk now. */
  const interrupt = useCallback(() => {
    void api.current.speech.stopAll().then(listenTurn);
  }, [listenTurn]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (s !== "active" && live.current) end();
    });
    return () => {
      sub.remove();
      live.current = false;
    };
  }, [end]);

  return { active, start, end, answered, interrupt };
}
