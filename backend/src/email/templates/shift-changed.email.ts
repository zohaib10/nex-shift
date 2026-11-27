import type { EmailContent } from '../email.service';
import { emailButton, emailLayout, escapeHtml, frontendUrl } from './layout';
import {
  shiftLineText,
  shiftTableHtml,
  type EmailShiftLine,
} from './shift-lines';

/**
 * updated    — its times changed (`previous` is the old time)
 * cancelled  — called off; it stays on their schedule, crossed out
 * removed    — deleted from their schedule
 * unassigned — given to someone else
 * assigned   — newly given to them
 */
export type ShiftChange =
  | 'updated'
  | 'cancelled'
  | 'removed'
  | 'unassigned'
  | 'assigned';

const COPY: Record<
  ShiftChange,
  { subject: string; heading: string; lead: string }
> = {
  updated: {
    subject: 'Your shift has changed',
    heading: 'Shift changed',
    lead: 'One of your shifts has new times.',
  },
  cancelled: {
    subject: 'Your shift was cancelled',
    heading: 'Shift cancelled',
    lead: "This shift was cancelled. You don't need to come in.",
  },
  removed: {
    subject: 'A shift was removed from your schedule',
    heading: 'Shift removed',
    lead: "This shift was removed from your schedule. You don't need to come in.",
  },
  unassigned: {
    subject: "You're no longer on a shift",
    heading: 'Shift reassigned',
    lead: "This shift has been given to someone else. You don't need to come in.",
  },
  assigned: {
    subject: 'You have a new shift',
    heading: 'New shift',
    lead: 'You were added to this shift.',
  },
};

/** Sent to the assignee when a published shift of theirs changes. */
export function shiftChangedEmail({
  firstName,
  orgName,
  change,
  shift,
  previousTime,
}: {
  firstName: string;
  orgName: string;
  change: ShiftChange;
  shift: EmailShiftLine;
  /** For `updated`: what it was, e.g. "Mon, Nov 30, 9:00 AM – 5:00 PM". */
  previousTime?: string;
}): EmailContent {
  const copy = COPY[change];
  const link = frontendUrl('/dashboard/schedule');
  const was = previousTime ? `Previously: ${previousTime}` : '';

  return {
    subject: `${orgName}: ${copy.subject}`,
    text: `Hi ${firstName},\n\n${copy.lead}\n\n${shiftLineText(shift)}${was ? `\n${was}` : ''}\n\nView your schedule: ${link}`,
    html: emailLayout(
      `
      <h1 style="color: #07090E; margin-bottom: 8px;">${copy.heading}</h1>
      <p>Hi ${escapeHtml(firstName)}, ${copy.lead}</p>
      ${shiftTableHtml([shift])}
      ${was ? `<p style="color: #777; font-size: 13px;">${escapeHtml(was)}</p>` : ''}
      ${emailButton(link, shift.needsResponse ? 'Respond to shift' : 'View my schedule')}
      <p style="color: #999; font-size: 13px;">Sent by ${escapeHtml(orgName)} on NexShift.</p>
    `,
      560,
    ),
  };
}
