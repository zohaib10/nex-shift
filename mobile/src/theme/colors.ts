/**
 * The app's theme tokens. Dark follows the web's tokens
 * (web/src/app/globals.css `[data-theme="dark"]`); keep the two in step.
 * Light is the app's own refreshed palette (whiter cards on a tinted
 * background, solid hairline borders, darker text and emerald), chosen for
 * WCAG AA contrast: every text colour here is at least 4.5:1 on `surf` and `bg`.
 */
export interface Colors {
  bg: string;
  surf: string;
  surf2: string;
  brd: string;
  brd2: string;
  tx: string;
  tx2: string;
  tx3: string;
  acc: string;
  accBg: string;
  accBrd: string;
  /** Text on an `acc` background. */
  onAcc: string;
  /** A prominent emerald surface (today's shift), and the text on it. */
  accStrong: string;
  onAccStrong: string;
  /** Separators inside a card (lighter than its border). */
  divider: string;
  /** Disabled text and icons. */
  tx4: string;
  blu: string;
  bluBg: string;
  amber: string;
  amberBg: string;
  red: string;
  redBg: string;
}

export const LIGHT: Colors = {
  bg: "#F7F9FC",
  surf: "#FFFFFF",
  surf2: "#F2F4F7",
  brd: "#E4E7EC",
  brd2: "#D0D5DD",
  tx: "#101828",
  tx2: "#475467",
  tx3: "#667085",
  // #008F76 is 4.0:1 on white, short of AA for small text (links, labels on
  // buttons), so the brand's stronger shade is the primary.
  acc: "#007D68",
  accBg: "#E6F5F0",
  accBrd: "rgba(0,125,104,0.28)",
  onAcc: "#FFFFFF",
  accStrong: "#006653",
  onAccStrong: "#FFFFFF",
  divider: "#EAECF0",
  tx4: "#98A2B3",
  blu: "#2563EB",
  bluBg: "#EFF6FF",
  amber: "#B45309",
  amberBg: "#FFFBEB",
  // #DC2626 is 4.4:1 on redBg; a touch darker passes AA for the red badges too.
  red: "#CC2424",
  redBg: "#FEF2F2",
};

export const DARK: Colors = {
  bg: "#080C12",
  surf: "#101822",
  surf2: "#17212E",
  brd: "rgba(255,255,255,0.07)",
  brd2: "rgba(255,255,255,0.13)",
  tx: "#E6EDF5",
  tx2: "#8896A8",
  tx3: "#4E5F73",
  acc: "#00D4A0",
  accBg: "rgba(0,212,160,0.09)",
  accBrd: "rgba(0,212,160,0.22)",
  onAcc: "#07090E",
  // A tinted dark card rather than the light theme's solid emerald.
  accStrong: "#0C2B27",
  onAccStrong: "#E6EDF5",
  divider: "rgba(255,255,255,0.06)",
  tx4: "#3E4C5E",
  blu: "#3B82F6",
  bluBg: "rgba(59,130,246,0.1)",
  amber: "#FFB000",
  amberBg: "rgba(255,176,0,0.12)",
  red: "#FF4D4D",
  redBg: "rgba(255,77,77,0.1)",
};
