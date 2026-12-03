/**
 * Hiding personal data in logs. Logs go to third parties (Render, Better
 * Stack), so they carry ids rather than names, and at most a masked email.
 * Never log passwords, tokens, verification codes, API keys or request bodies.
 */

/** "jane.doe@clinic.com" → "j***@clinic.com". Enough to tell recipients apart, not to read them. */
export function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!domain) return '***';
  return `${local.slice(0, 1)}***@${domain}`;
}
