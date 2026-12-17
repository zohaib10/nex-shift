/**
 * A US phone number as stored: +15551234567 (E.164), from whatever was
 * typed ("(555) 123-4567", "555.123.4567", "+1 555 123 4567"). Null if it
 * isn't a complete US number (area code and exchange can't start with 0 or 1).
 * The apps format and check it too (web/src/features/auth/utils/phone.ts).
 */
export function normalizeUsPhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  const national =
    digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits;
  return /^[2-9]\d{2}[2-9]\d{6}$/.test(national) ? `+1${national}` : null;
}
