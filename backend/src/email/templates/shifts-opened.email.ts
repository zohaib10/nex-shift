import type { EmailContent } from '../email.service';
import { emailButton, emailLayout, escapeHtml, frontendUrl } from './layout';
import {
  shiftLineText,
  shiftTableHtml,
  type EmailShiftLine,
} from './shift-lines';

/**
 * Sent to a location's managers when someone who was scheduled there deletes
 * their NexShift account: their upcoming shifts are now open. The person
 * isn't named, since their account (and name) is gone.
 */
export function shiftsOpenedEmail({
  managerFirstName,
  locationName,
  shifts,
}: {
  managerFirstName: string;
  locationName: string;
  shifts: EmailShiftLine[];
}): EmailContent {
  const link = frontendUrl('/dashboard/schedule');
  const count = shifts.length === 1 ? '1 shift' : `${shifts.length} shifts`;
  return {
    subject: `${count} at ${locationName} need cover`,
    text: `Hi ${managerFirstName},\n\nA team member deleted their NexShift account, so these upcoming shifts at ${locationName} are now open:\n\n${shifts.map(shiftLineText).join('\n')}\n\nFind cover: ${link}`,
    html: emailLayout(
      `
      <h1 style="color: #07090E; margin-bottom: 8px;">Shifts need cover</h1>
      <p>Hi ${escapeHtml(managerFirstName)}, a team member deleted their NexShift account, so these upcoming shifts at <strong>${escapeHtml(locationName)}</strong> are now open.</p>
      ${shiftTableHtml(shifts)}
      ${emailButton(link, 'Find cover')}
    `,
      560,
    ),
  };
}
