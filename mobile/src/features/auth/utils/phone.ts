// Copied from web/src/features/auth/utils/phone.ts — keep the two in step.
/**
 * US phone numbers (NexShift is US-only: states, ZIPs). Typed or pasted in
 * any shape ("5551234567", "+1 555-123-4567"), shown as (555) 123-4567,
 * sent as +15551234567. The backend checks and normalizes again
 * (backend/src/common/phone.ts). Copied into the app
 */

/** The 10 national digits, without a leading country code 1. Area codes never start with 0 or 1. */
function nationalDigits(value: string): string {
  const digits = value.replace(/\D/g, "");
  return (digits.startsWith("1") ? digits.slice(1) : digits).slice(0, 10);
}

/** As the person types: (555, (555) 123, (555) 123-4567. */
export function formatPhoneInput(value: string): string {
  const d = nationalDigits(value);
  if (d.length === 0) return "";
  if (d.length <= 3) return `(${d}`;
  if (d.length <= 6) return `(${d.slice(0, 3)}) ${d.slice(3)}`;
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
}

/** A complete US number: 10 digits, with an area code and exchange that don't start with 0 or 1. */
export function isValidPhone(value: string): boolean {
  return /^[2-9]\d{2}[2-9]\d{6}$/.test(nationalDigits(value));
}

/** +15551234567, what's sent and stored. */
export function toE164(value: string): string {
  return `+1${nationalDigits(value)}`;
}

/** A stored number (+15551234567) for display: (555) 123-4567. Older numbers in other shapes are shown as they are. */
export function formatPhoneDisplay(value: string | null | undefined): string | null {
  if (!value) return null;
  return isValidPhone(value) ? formatPhoneInput(value) : value;
}
