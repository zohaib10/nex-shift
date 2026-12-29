import { useEffect } from "react";
import { Pressable, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { GestureDetector, GestureHandlerRootView, usePanGesture } from "react-native-gesture-handler";
import { Feather } from "@expo/vector-icons";
import { useColors } from "@/theme/useColors";
import { NiaMascot } from "./NiaMascot";
import type { NiaState } from "../utils/nia-states";

const SIZE = 64;
/** How much stays hidden past the right edge when docked. */
const TUCK = 38;

/**
 * Nia, docked at the right edge above the tab bar, mostly tucked away so
 * she doesn't cover controls. Bringing her out never starts the microphone. Swipe left (or tap the visible part)
 * to bring it out; swipe right to tuck it back. Once out, tapping it talks
 * (push-to-talk) and the chat button beside it opens the full chat.
 * Screen readers get the same as actions.
 */
export function AssistantMascot({
  state,
  revealed,
  bottom,
  bubble,
  onReveal,
  onDock,
  onTalk,
  onOpenChat,
}: {
  state: NiaState;
  revealed: boolean;
  bottom: number;
  bubble: React.ReactNode;
  onReveal: () => void;
  onDock: () => void;
  onTalk: () => void;
  onOpenChat: () => void;
}) {
  const c = useColors();
  const x = useSharedValue(revealed ? 0 : TUCK);
  useEffect(() => {
    x.set(withSpring(revealed ? 0 : TUCK, { damping: 18 }));
  }, [revealed, x]);

  const pan = usePanGesture({
    runOnJS: true,
    activeOffsetX: [-12, 12],
    failOffsetY: [-14, 14],
    onUpdate: (e) => {
      const base = revealed ? 0 : TUCK;
      x.set(Math.min(TUCK, Math.max(0, base + e.translationX)));
    },
    onDeactivate: (e) => {
      const out = e.velocityX < -250 || (e.velocityX < 250 && x.get() < TUCK / 2);
      x.set(withSpring(out ? 0 : TUCK, { damping: 18 }));
      if (out) onReveal();
      else onDock();
    },
  });
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));

  return (
    <GestureHandlerRootView
      pointerEvents="box-none"
      style={{ position: "absolute", right: 0, bottom, alignItems: "flex-end", gap: 8 }}
    >
      {revealed && bubble && <View style={{ marginRight: 12 }}>{bubble}</View>}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }} pointerEvents="box-none">
        {revealed && (
          <Pressable
            onPress={onOpenChat}
            accessibilityRole="button"
            accessibilityLabel="Chat with Nia"
            style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.surf, borderWidth: 1, borderColor: c.brd2, alignItems: "center", justifyContent: "center" }}
          >
            <Feather name="message-circle" size={18} color={c.acc} />
          </Pressable>
        )}
        <GestureDetector gesture={pan}>
          <Animated.View style={[{ paddingRight: 6 }, style]}>
            <Pressable
              onPress={revealed ? onTalk : onReveal}
              onLongPress={onOpenChat}
              accessibilityRole="button"
              accessibilityLabel={revealed ? "Nia: tap to start or end a voice conversation" : "Nia: show"}
              accessibilityHint={revealed ? "Long press opens the chat" : undefined}
              accessibilityActions={[
                { name: "activate", label: revealed ? "Talk" : "Show" },
                { name: "longpress", label: "Open chat" },
                ...(revealed ? [{ name: "dismiss", label: "Tuck away" }] : []),
              ]}
              onAccessibilityAction={(e) => {
                if (e.nativeEvent.actionName === "longpress") onOpenChat();
                else if (e.nativeEvent.actionName === "dismiss") onDock();
                else if (revealed) onTalk();
                else onReveal();
              }}
              style={{
                width: SIZE + 8,
                height: SIZE + 8,
                borderRadius: (SIZE + 8) / 2,
                backgroundColor: c.surf,
                borderWidth: 1,
                borderColor: c.accBrd,
                alignItems: "center",
                justifyContent: "center",
                shadowColor: "#000",
                shadowOpacity: 0.18,
                shadowRadius: 8,
                shadowOffset: { width: 0, height: 3 },
                elevation: 6,
              }}
            >
              <NiaMascot state={state} size={SIZE - 8} visible={revealed} />
            </Pressable>
          </Animated.View>
        </GestureDetector>
      </View>
    </GestureHandlerRootView>
  );
}
