import { useCallback, useEffect, useRef, useState } from "react";

interface Speech {
  listen: (onFinal: (text: string) => void, onNothing?: () => void) => void;
  speak: (text: string, onDone?: () => void) => void;
  stopAll: () => void;
}

/**
 * Hands-free voice conversation, like a voice chat: one tap starts it, then
 * Nia listens, the words are sent, she reads the answer aloud and listens
 * again, until the person ends it. It also ends on silence, on a failed
 * answer, when the tab is hidden and when the panel closes, so nothing ever
 * listens in the background. Interrupting stops her reading and listens.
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
    api.current.speech.stopAll();
  }, []);

  const listenTurn = useCallback(() => {
    if (!live.current) return;
    api.current.speech.listen(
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
      api.current.speech.speak(text, listenTurn);
      return true;
    },
    [listenTurn],
  );

  /** Cut Nia off and talk now. */
  const interrupt = useCallback(() => {
    api.current.speech.stopAll();
    listenTurn();
  }, [listenTurn]);

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden" && live.current) end();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      live.current = false;
    };
  }, [end]);

  return { active, start, end, answered, interrupt };
}
