import { useEffect, useState } from "react";
import { Keyboard, LayoutAnimation, Platform, type KeyboardEvent } from "react-native";

/**
 * How much of the screen the keyboard covers, on iOS (0 elsewhere). For a
 * page-sheet modal, where KeyboardAvoidingView measures from the sheet's top
 * rather than the screen's and lifts the content too little. Changes animate
 * with the keyboard.
 */
export function useKeyboardHeight() {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    if (Platform.OS !== "ios") return;
    const update = (e: KeyboardEvent, next: number) => {
      LayoutAnimation.configureNext({
        duration: e.duration || 250,
        update: { type: LayoutAnimation.Types.keyboard },
      });
      setHeight(next);
    };
    const subs = [
      Keyboard.addListener("keyboardWillChangeFrame", (e) => update(e, e.endCoordinates.height)),
      Keyboard.addListener("keyboardWillHide", (e) => update(e, 0)),
    ];
    return () => subs.forEach((s) => s.remove());
  }, []);
  return height;
}
