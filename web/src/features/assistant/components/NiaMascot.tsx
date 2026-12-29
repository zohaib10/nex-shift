/* eslint-disable @next/next/no-img-element -- animated GIFs, served as-is from /public/nia */
import { NIA_ASSETS } from "../utils/nia-assets.generated";
import { niaArtwork, type NiaState } from "../utils/nia-states";
import { usePageVisible, useReducedMotion } from "../hooks/useMotionPreference";
import { NiaRobot } from "./NiaRobot";

/**
 * Nia, in one of her states. Plays that state's artwork from assets/nia/
 * (idle's when the state has none), the still version with reduced motion
 * or while the tab is hidden, and the drawn robot when there's no artwork.
 * Bubbles, indicators and waveforms are drawn by the callers, never baked
 * into this. Frames are centre-cropped to a square, so wider artwork (with
 * empty sides) shows Nia at the same size as the square ones. Decorative: callers label the button around it.
 */
export function NiaMascot({ state, size = 56 }: { state: NiaState; size?: number }) {
  const reduced = useReducedMotion();
  const visible = usePageVisible();
  const art = niaArtwork(NIA_ASSETS, state, reduced || !visible);
  if (!art) return <NiaRobot state={state} size={size} />;
  return (
    <span className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      {state === "listening" && <span className="nia-ring absolute inset-0 rounded-full border-2 border-acc" />}
      <img
        key={state}
        src={art}
        alt=""
        width={size}
        height={size}
        draggable={false}
        className={`h-full w-full object-cover object-center transition-opacity duration-200 nia-${state === "idle" ? "static" : state}`}
      />
    </span>
  );
}
