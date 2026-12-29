import type { NiaState } from "../utils/nia-states";

/**
 * The drawn stand-in for Nia when there's no artwork in assets/nia/ (see
 * scripts/sync-nia-assets.mjs): an SVG robot, moved by CSS classes in
 * globals.css (`nia-*`), which only animate without prefers-reduced-motion.
 */
export function NiaRobot({ state, size }: { state: NiaState; size: number }) {
  const tone = state === "error" ? "#E5484D" : "var(--acc)";
  return (
    <span className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      {state === "listening" && <span className="nia-ring absolute inset-0 rounded-full border-2 border-acc" />}
      <svg width={size} height={size} viewBox="0 0 64 64" className={`nia-${state}`} aria-hidden="true">
        <line x1="32" y1="6" x2="32" y2="14" stroke={tone} strokeWidth="3" strokeLinecap="round" />
        <circle cx="32" cy="6" r="4" fill={tone} />
        <rect x="10" y="14" width="44" height="36" rx="12" fill="var(--surf)" stroke={tone} strokeWidth="3" />
        <rect x="4" y="26" width="6" height="12" rx="3" fill={tone} />
        <rect x="54" y="26" width="6" height="12" rx="3" fill={tone} />
        <circle cx="24" cy="30" r={state === "thinking" ? 2.2 : 3} fill="var(--tx)" />
        <circle cx="40" cy="30" r={state === "thinking" ? 2.2 : 3} fill="var(--tx)" />
        <rect
          x="25"
          y="39"
          width="14"
          height="4"
          rx="2"
          fill={state === "error" ? "#E5484D" : "var(--tx2)"}
          className={state === "speaking" ? "nia-mouth-speaking" : undefined}
        />
        <rect x="20" y="54" width="24" height="6" rx="3" fill={tone} />
      </svg>
    </span>
  );
}
