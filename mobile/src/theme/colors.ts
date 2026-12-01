/**
 * The web app's theme tokens (web/src/app/globals.css `:root` and
 * `[data-theme="dark"]`), as values, plus the status colours its components
 * use (#FFB000, #FF4D4D, #07090E on accent). Keep the two in step.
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
  blu: string;
  bluBg: string;
  amber: string;
  amberBg: string;
  red: string;
  redBg: string;
}

export const LIGHT: Colors = {
  bg: "#F6F8FA",
  surf: "#FFFFFF",
  surf2: "#F2F4F7",
  brd: "rgba(0,0,0,0.07)",
  brd2: "rgba(0,0,0,0.13)",
  tx: "#0C1117",
  tx2: "#566170",
  tx3: "#9AA4AE",
  acc: "#009E76",
  accBg: "rgba(0,158,118,0.07)",
  accBrd: "rgba(0,158,118,0.18)",
  onAcc: "#07090E",
  blu: "#2563EB",
  bluBg: "rgba(37,99,235,0.07)",
  amber: "#FFB000",
  amberBg: "rgba(255,176,0,0.12)",
  red: "#FF4D4D",
  redBg: "rgba(255,77,77,0.1)",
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
  blu: "#3B82F6",
  bluBg: "rgba(59,130,246,0.1)",
  amber: "#FFB000",
  amberBg: "rgba(255,176,0,0.12)",
  red: "#FF4D4D",
  redBg: "rgba(255,77,77,0.1)",
};
