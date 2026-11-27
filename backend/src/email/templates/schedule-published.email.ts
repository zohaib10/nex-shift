import type { EmailContent } from '../email.service';
import { emailButton, emailLayout, escapeHtml, frontendUrl } from './layout';
import {
  shiftLineText,
  shiftTableHtml,
  type EmailShiftLine,
} from './shift-lines';

/** Sent to each person when a manager publishes shifts for them. */
export function schedulePublishedEmail({
  firstName,
  orgName,
  shifts,
}: {
  firstName: string;
  orgName: string;
  shifts: EmailShiftLine[];
}): EmailContent {
  const link = frontendUrl('/dashboard/schedule');
  const toAnswer = shifts.filter((s) => s.needsResponse).length;
  const count = `${shifts.length} shift${shifts.length === 1 ? '' : 's'}`;
  const ask =
    toAnswer > 0
      ? `${toAnswer} ${toAnswer === 1 ? 'is' : 'are'} outside your availability, so please accept or decline ${toAnswer === 1 ? 'it' : 'them'}.`
      : '';

  return {
    subject: `${orgName}: you have ${count} scheduled${toAnswer ? ' (action needed)' : ''}`,
    text: `Hi ${firstName},\n\n${orgName} published your schedule: ${count}.${ask ? ` ${ask}` : ''}\n\n${shifts.map(shiftLineText).join('\n')}\n\nView your schedule: ${link}`,
    html: emailLayout(
      `
      <h1 style="color: #07090E; margin-bottom: 8px;">Your schedule is out</h1>
      <p>Hi ${escapeHtml(firstName)}, <strong>${escapeHtml(orgName)}</strong> published ${count} for you.</p>
      ${ask ? `<p style="color: #B07800;"><strong>${ask}</strong></p>` : ''}
      ${shiftTableHtml(shifts)}
      ${emailButton(link, toAnswer ? 'Respond to shifts' : 'View my schedule')}
    `,
      560,
    ),
  };
}
