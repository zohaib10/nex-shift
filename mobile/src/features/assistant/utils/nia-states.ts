// Copied from web/src/features/assistant/utils/nia-states.ts — keep them in step. Mobile values are require()d modules.
/** Nia's mascot states; each may have artwork (scripts/sync-nia-assets.mjs). */
export const NIA_STATES = ["idle", "greeting", "listening", "thinking", "speaking", "success", "error", "sleepy"] as const;
export type NiaState = (typeof NIA_STATES)[number];

/** Per state: an animation and, for reduced motion, a still. Paths (web) or required modules (mobile). */
export type NiaAssets<T = number> = Partial<Record<NiaState, { animated?: T; still?: T }>>;

/** The artwork for a state: its own, else idle's; null when there's none at all. */
export function niaArtwork<T>(assets: NiaAssets<T>, state: NiaState, reducedMotion: boolean): T | null {
  const own = assets[state];
  const idle = assets.idle;
  const pick = (a?: { animated?: T; still?: T }) => (reducedMotion ? (a?.still ?? a?.animated) : (a?.animated ?? a?.still));
  return pick(own) ?? pick(idle) ?? null;
}
