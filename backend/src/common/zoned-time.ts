/**
 * Wall-clock parts of an instant in an IANA timezone. Mirrors the web app's
 * features/schedule/utils/time.ts so both sides agree on local days and times.
 */
function partsIn(date: Date, tz: string) {
  const f = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const p: Record<string, string> = {};
  for (const part of f.formatToParts(date)) p[part.type] = part.value;
  return { y: p.year, m: p.month, d: p.day, h: +p.hour, min: +p.minute };
}

/** "YYYY-MM-DD" the instant falls on in `tz`. */
export function dateKeyIn(date: Date, tz: string): string {
  const p = partsIn(date, tz);
  return `${p.y}-${p.m}-${p.d}`;
}

/** Minutes since local midnight in `tz`. */
export function minutesIn(date: Date, tz: string): number {
  const p = partsIn(date, tz);
  return p.h * 60 + p.min;
}

export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** 0 = Monday … 6 = Sunday. */
export function weekdayOf(day: string): number {
  return (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7;
}

/** How a shift reads in an email, in the location's timezone: "Mon, Nov 30" and "9:00 AM – 5:00 PM". */
export function describeShiftTime(startsAt: Date, endsAt: Date, tz: string) {
  const day = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
  const time = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hour: 'numeric',
    minute: '2-digit',
  });
  const overnight = dateKeyIn(startsAt, tz) !== dateKeyIn(endsAt, tz);
  return {
    day: day.format(startsAt),
    time: `${time.format(startsAt)} – ${time.format(endsAt)}${overnight ? ' (next day)' : ''}`,
  };
}
