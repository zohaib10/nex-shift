import { useEffect } from "react";
import { View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle, Line, Rect } from "react-native-svg";
import { useColors } from "@/theme/useColors";

import type { NiaState } from "../utils/nia-states";

export type MascotState = NiaState;

/**
 * Nia's stand-in when there's no artwork in assets/nia/ (NiaMascot picks):
 * drawn in SVG, and each state is a simple
 * Reanimated motion: idle bobs, greeting waves, listening pulses a ring,
 * thinking tilts, speaking moves the mouth, success and error colour it.
 * Swap in artwork per state when it exists.
 */
export function RobotMascot({ state, size = 64 }: { state: MascotState; size?: number }) {
  const c = useColors();
  const bob = useSharedValue(0);
  const tilt = useSharedValue(0);
  const ring = useSharedValue(0);
  const mouth = useSharedValue(1);

  useEffect(() => {
    [bob, tilt, ring, mouth].forEach((v) => cancelAnimation(v));
    bob.value = 0;
    tilt.value = 0;
    ring.value = 0;
    mouth.value = 1;
    const loop = (a: number, b: number, ms: number) =>
      withRepeat(withSequence(withTiming(a, { duration: ms }), withTiming(b, { duration: ms })), -1, true);
    switch (state) {
      case "idle":
        bob.value = loop(-2, 2, 1400);
        break;
      case "greeting":
        tilt.value = withSequence(
          withTiming(-12, { duration: 160 }),
          withTiming(12, { duration: 220 }),
          withTiming(-8, { duration: 200 }),
          withSpring(0),
        );
        break;
      case "listening":
        ring.value = withRepeat(withTiming(1, { duration: 1100, easing: Easing.out(Easing.quad) }), -1, false);
        break;
      case "thinking":
        tilt.value = loop(-7, 7, 600);
        break;
      case "speaking":
        mouth.value = loop(0.3, 1.6, 140);
        break;
      case "success":
        bob.value = withSequence(withTiming(-8, { duration: 180 }), withSpring(0));
        break;
      case "error":
        tilt.value = withSequence(
          withTiming(-6, { duration: 70 }),
          withTiming(6, { duration: 70 }),
          withTiming(-6, { duration: 70 }),
          withSpring(0),
        );
        break;
    }
  }, [state, bob, tilt, ring, mouth]);

  const body = useAnimatedStyle(() => ({
    transform: [{ translateY: bob.value }, { rotate: `${tilt.value}deg` }],
  }));
  const pulse = useAnimatedStyle(() => ({
    opacity: 0.5 * (1 - ring.value),
    transform: [{ scale: 1 + ring.value * 0.45 }],
  }));
  const mouthStyle = useAnimatedStyle(() => ({ transform: [{ scaleY: mouth.value }] }));

  const tone = state === "error" ? c.red : c.acc;
  const eyes = state === "thinking" ? 2.2 : 3;
  const s = size;
  return (
    <View style={{ width: s, height: s, alignItems: "center", justifyContent: "center" }} accessible={false}>
      {state === "listening" && (
        <Animated.View
          style={[{ position: "absolute", width: s, height: s, borderRadius: s / 2, borderWidth: 3, borderColor: c.acc }, pulse]}
        />
      )}
      <Animated.View style={body}>
        <Svg width={s} height={s} viewBox="0 0 64 64">
          <Line x1="32" y1="6" x2="32" y2="14" stroke={tone} strokeWidth="3" strokeLinecap="round" />
          <Circle cx="32" cy="6" r="4" fill={tone} />
          <Rect x="10" y="14" width="44" height="36" rx="12" fill={c.surf} stroke={tone} strokeWidth="3" />
          <Rect x="4" y="26" width="6" height="12" rx="3" fill={tone} />
          <Rect x="54" y="26" width="6" height="12" rx="3" fill={tone} />
          <Circle cx="24" cy="30" r={eyes} fill={c.tx} />
          <Circle cx="40" cy="30" r={eyes} fill={c.tx} />
          <Rect x="20" y="54" width="24" height="6" rx="3" fill={tone} />
        </Svg>
        <Animated.View
          style={[
            {
              position: "absolute",
              left: (s * 25) / 64,
              top: (s * 39) / 64,
              width: (s * 14) / 64,
              height: (s * 4) / 64,
              borderRadius: 2,
              backgroundColor: state === "error" ? c.red : c.tx2,
            },
            mouthStyle,
          ]}
        />
      </Animated.View>
    </View>
  );
}
