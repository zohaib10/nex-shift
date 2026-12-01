import type { EmailContent } from '../email.service';
import { emailButton, emailLayout, escapeHtml, frontendUrl } from './layout';
import {
  shiftLineText,
  shiftTableHtml,
  type EmailShiftLine,
} from './shift-lines';

export type ShiftRequestOutcome = 'approved' | 'denied' | 'declined';

const HEADINGS: Record<ShiftRequestOutcome, string> = {
  approved: 'Request approved',
  denied: 'Request denied',
  declined: 'Swap declined',
};

/** To the requester (and, for a swap, the coworker): what happened to a request. */
export function shiftRequestAnsweredEmail({
  firstName,
  outcome,
  byName,
  summary,
  shifts,
  note,
}: {
  firstName: string;
  outcome: ShiftRequestOutcome;
  /** Who decided: the manager, or the coworker who declined. */
  byName: string;
  /** E.g. "your request for time off", "the swap with Maria Lopez". */
  summary: string;
  shifts: EmailShiftLine[];
  note: string | null;
}): EmailContent {
  const link = frontendUrl('/dashboard/requests');
  const verb =
    outcome === 'approved'
      ? 'approved'
      : outcome === 'denied'
        ? 'denied'
        : 'declined';
  const after =
    outcome === 'approved'
      ? ' Your schedule has been updated.'
      : ' Your schedule hasn’t changed.';
  return {
    subject: `${byName} ${verb} ${summary}`,
    text: `Hi ${firstName},\n\n${byName} ${verb} ${summary}.${after}\n\n${shifts.map(shiftLineText).join('\n')}${note ? `\n\nNote: ${note}` : ''}\n\nSee your requests: ${link}`,
    html: emailLayout(
      `
      <h1 style="color: #07090E; margin-bottom: 8px;">${HEADINGS[outcome]}</h1>
      <p>Hi ${escapeHtml(firstName)}, <strong>${escapeHtml(byName)}</strong> ${verb} ${escapeHtml(summary)}.${after}</p>
      ${shiftTableHtml(shifts)}
      ${note ? `<p style="color: #555;"><em>“${escapeHtml(note)}”</em></p>` : ''}
      ${emailButton(link, 'View requests')}
    `,
      560,
    ),
  };
}
