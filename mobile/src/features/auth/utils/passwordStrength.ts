// Copied from web/src/features/auth/components/PasswordStrength.tsx (the scoring) — keep the two in step.

export const STRENGTH_LABELS = ["Weak", "Fair", "Good", "Strong"];

/** 0–4: one point each for length ≥ 8, an uppercase letter, a digit, a symbol. */
export function strengthScore(val: string): number {
  if (!val) return 0;
  let score = 0;
  if (val.length >= 8) score++;
  if (/[A-Z]/.test(val)) score++;
  if (/[0-9]/.test(val)) score++;
  if (/[^A-Za-z0-9]/.test(val)) score++;
  return score;
}
