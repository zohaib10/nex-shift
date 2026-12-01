import type { EmailContent } from '../email.service';
import { emailButton, emailLayout, escapeHtml, frontendUrl } from './layout';
import {
  shiftLineText,
  shiftTableHtml,
  type EmailShiftLine,
} from './shift-lines';

/**
 * To a location's managers: a request is waiting for them. For a swap, sent
 * once the coworker has agreed.
 */
export function shiftRequestSubmittedEmail({
  managerFirstName,
  requesterName,
  summary,
  shifts,
  reason,
}: {
  managerFirstName: string;
  requesterName: string;
  /** E.g. "time off", "to swap shifts with Maria Lopez". */
  summary: string;
  /** The shift(s) involved. */
  shifts: EmailShiftLine[];
  reason: string | null;
}): EmailContent {
  const link = frontendUrl('/dashboard/requests');
  return {
    subject: `${requesterName} is asking for ${summary}`,
    text: `Hi ${managerFirstName},\n\n${requesterName} is asking for ${summary}.\n\n${shifts.map(shiftLineText).join('\n')}${reason ? `\n\nReason: ${reason}` : ''}\n\nReview it: ${link}`,
    html: emailLayout(
      `
      <h1 style="color: #07090E; margin-bottom: 8px;">Shift request</h1>
      <p>Hi ${escapeHtml(managerFirstName)}, <strong>${escapeHtml(requesterName)}</strong> is asking for ${escapeHtml(summary)}.</p>
      ${shiftTableHtml(shifts)}
      ${reason ? `<p style="color: #555;"><em>“${escapeHtml(reason)}”</em></p>` : ''}
      ${emailButton(link, 'Review request')}
    `,
      560,
    ),
  };
}
