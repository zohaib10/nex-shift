import type { EmailContent } from '../email.service';
import { emailButton, emailLayout, escapeHtml, frontendUrl } from './layout';
import {
  shiftLineText,
  shiftTableHtml,
  type EmailShiftLine,
} from './shift-lines';

/** Sent to a location's managers when someone declines a shift; it's now open. */
export function shiftDeclinedEmail({
  managerFirstName,
  declinedByName,
  shift,
}: {
  managerFirstName: string;
  declinedByName: string;
  shift: EmailShiftLine;
}): EmailContent {
  const link = frontendUrl('/dashboard/schedule');
  return {
    subject: `${declinedByName} declined a shift at ${shift.locationName}`,
    text: `Hi ${managerFirstName},\n\n${declinedByName} declined this shift because it's outside their availability. It's now an open shift.\n\n${shiftLineText(shift)}\n\nFind someone to cover it: ${link}`,
    html: emailLayout(
      `
      <h1 style="color: #07090E; margin-bottom: 8px;">Shift declined</h1>
      <p>Hi ${escapeHtml(managerFirstName)}, <strong>${escapeHtml(declinedByName)}</strong> declined this shift because it's outside their availability. It's now an open shift.</p>
      ${shiftTableHtml([shift])}
      ${emailButton(link, 'Find cover')}
    `,
      560,
    ),
  };
}
