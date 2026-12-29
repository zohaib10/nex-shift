import { View } from "react-native";
import { Image } from "expo-image";
import { NIA_ASSETS } from "../utils/nia-assets.generated";
import { niaArtwork, type NiaState } from "../utils/nia-states";
import { useAppActive, useReducedMotion } from "../hooks/useMotion";
import { RobotMascot } from "./RobotMascot";

/**
 * Nia, in one of her states (web: NiaMascot). Plays that state's artwork
 * from assets/nia/ with expo-image (idle's when the state has none), holds
 * still with Reduce Motion, in the background or while hidden (`visible`),
 * and falls back to the drawn robot when there's no artwork. Bubbles and
 * indicators are drawn by the callers, never baked into this.
 */
export function NiaMascot({ state, size = 64, visible = true }: { state: NiaState; size?: number; visible?: boolean }) {
  const reduced = useReducedMotion();
  const active = useAppActive();
  const still = reduced || !active || !visible;
  const art = niaArtwork(NIA_ASSETS, state, still);
  if (!art) return <RobotMascot state={state} size={size} />;
  return (
    <View style={{ width: size, height: size }} accessible={false}>
      <Image
        source={art}
        style={{ width: size, height: size }}
        // Centre-cropped to a square: wider artwork has empty sides, and Nia stays the same size.
        contentFit="cover"
        contentPosition="center"
        autoplay={!still}
        transition={150}
        accessible={false}
      />
    </View>
  );
}
