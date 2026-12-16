import type { EmailContent } from '../email.service';
import { emailButton, emailLayout, escapeHtml, frontendUrl } from './layout';

/** The link resets on the web; the code resets in the app. Both expire together. */
export function passwordResetEmail({
  firstName,
  token,
  code,
}: {
  firstName: string;
  token: string;
  code: string;
}): EmailContent {
  const resetLink = frontendUrl(`/reset-password?token=${token}`);
  return {
    subject: 'Reset your NexShift password',
    text: `Hi ${firstName},\n\nReset your NexShift password here: ${resetLink}\n\nUsing the NexShift app? Enter this code instead: ${code}\n\nThe link and code expire in 15 minutes. If you didn't request this, you can ignore this email.`,
    html: emailLayout(`
      <h1 style="color: #07090E; margin-bottom: 24px;">Reset your password</h1>
      <p>Hi ${escapeHtml(firstName)},</p>
      <p>We received a request to reset your password for your NexShift account.</p>
      ${emailButton(resetLink, 'Reset Password')}
      <p>Using the NexShift app? Enter this code instead:</p>
      <p style="font-size: 28px; font-weight: 700; letter-spacing: 6px; color: #07090E; margin: 8px 0 20px;">${escapeHtml(code)}</p>
      <p style="color: #999; font-size: 13px;">The link and code expire in 15 minutes. If you didn't request this, you can safely ignore this email.</p>
    `),
  };
}
