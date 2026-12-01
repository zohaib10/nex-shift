import type { EmailContent } from '../email.service';
import { emailButton, emailLayout, escapeHtml, frontendUrl } from './layout';
import {
  shiftLineText,
  shiftTableHtml,
  type EmailShiftLine,
} from './shift-lines';

/** To a coworker: someone wants to trade one of their shifts for one of yours. */
export function shiftSwapProposedEmail({
  firstName,
  requesterName,
  yourShift,
  theirShift,
  reason,
}: {
  firstName: string;
  requesterName: string;
  /** The coworker's shift, which the requester would take. */
  yourShift: EmailShiftLine;
  /** The requester's shift, which the coworker would take. */
  theirShift: EmailShiftLine;
  reason: string | null;
}): EmailContent {
  const link = frontendUrl('/dashboard/requests');
  return {
    subject: `${requesterName} wants to swap shifts with you`,
    text: `Hi ${firstName},\n\n${requesterName} wants to swap shifts with you.\n\nYou'd give up:\n${shiftLineText(yourShift)}\n\nAnd work instead:\n${shiftLineText(theirShift)}${reason ? `\n\nReason: ${reason}` : ''}\n\nIf you agree, a manager still has to approve it.\n\nAnswer: ${link}`,
    html: emailLayout(
      `
      <h1 style="color: #07090E; margin-bottom: 8px;">Swap request</h1>
      <p>Hi ${escapeHtml(firstName)}, <strong>${escapeHtml(requesterName)}</strong> wants to swap shifts with you.</p>
      <p style="margin-bottom: 0;"><strong>You'd give up</strong></p>
      ${shiftTableHtml([yourShift])}
      <p style="margin-bottom: 0;"><strong>And work instead</strong></p>
      ${shiftTableHtml([theirShift])}
      ${reason ? `<p style="color: #555;"><em>“${escapeHtml(reason)}”</em></p>` : ''}
      <p style="color: #777; font-size: 13px;">If you agree, a manager still has to approve it.</p>
      ${emailButton(link, 'Answer')}
    `,
      560,
    ),
  };
}
