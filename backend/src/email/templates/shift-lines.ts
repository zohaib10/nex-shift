import { escapeHtml } from './layout';

/** One shift as it appears in an email. All fields are display strings. */
export interface EmailShiftLine {
  day: string;
  time: string;
  locationName: string;
  positionName: string | null;
  /** Outside their availability: they must accept or decline. */
  needsResponse?: boolean;
}

export function shiftLineText(s: EmailShiftLine): string {
  return `- ${s.day}, ${s.time} at ${s.locationName}${s.positionName ? ` (${s.positionName})` : ''}${s.needsResponse ? ' — needs your response' : ''}`;
}

/** A table of shifts. Every field is escaped. */
export function shiftTableHtml(lines: EmailShiftLine[]): string {
  const rows = lines
    .map(
      (s) => `
      <tr>
        <td style="padding: 10px 12px; border-bottom: 1px solid #eee; white-space: nowrap;"><strong>${escapeHtml(s.day)}</strong></td>
        <td style="padding: 10px 12px; border-bottom: 1px solid #eee;">
          ${escapeHtml(s.time)}<br />
          <span style="color: #777; font-size: 13px;">${escapeHtml(s.locationName)}${s.positionName ? ` · ${escapeHtml(s.positionName)}` : ''}</span>
          ${s.needsResponse ? '<br /><span style="color: #B07800; font-size: 12px; font-weight: bold;">Outside your availability: please accept or decline</span>' : ''}
        </td>
      </tr>`,
    )
    .join('');
  return `<table style="width: 100%; border-collapse: collapse; font-size: 14px; margin: 16px 0;">${rows}</table>`;
}
