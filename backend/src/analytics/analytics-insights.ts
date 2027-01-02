import type { Coverage } from './analytics-calc';
import type { Insight } from './analytics.types';

/**
 * "Insights from Nia" on the Overview: fixed rules over the numbers the page
 * already shows, no model call. Each rule needs enough data to be fair (a
 * weekday seen at least twice, a few hours of gap, a real change) and says
 * nothing otherwise. At most three, most useful first.
 */

const WEEKDAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];
const PARTS = [
  { name: 'mornings', from: 0, to: 12 },
  { name: 'afternoons', from: 12, to: 17 },
  { name: 'evenings', from: 17, to: 24 },
];

export interface InsightInput {
  /** All locations in scope, combined (local time). */
  coverage: Coverage;
  /** Times each weekday occurs in the range. */
  weekdayCounts: number[];
  coverageRate: number | null;
  previousCoverageRate: number | null;
  locationCoverage: { name: string; rate: number | null }[];
  locationsWithoutHours: number;
  unassigned: number;
  previousUnassigned: number;
  pendingRequests: number;
  overtimePeople: number;
  thresholdHours: number;
  totalShifts: number;
}

const plural = (n: number, one: string, many = `${one}s`) =>
  `${n} ${n === 1 ? one : many}`;
const fmtHours = (minutes: number) => {
  const h = Math.round(minutes / 6) / 10;
  return `${h} ${h === 1 ? 'hour' : 'hours'}`;
};

export function buildInsights(i: InsightInput): Insight[] {
  const out: Insight[] = [];

  // The weekday and part of day with the most open time nobody covered.
  let worst: { day: number; part: number; gap: number } | null = null;
  for (let day = 0; day < 7; day++) {
    if (i.weekdayCounts[day] < 2) continue;
    PARTS.forEach((p, part) => {
      let gap = 0;
      for (let h = p.from; h < p.to; h++) {
        const c = day * 24 + h;
        gap += i.coverage.cellEligible[c] - i.coverage.cellCovered[c];
      }
      if (!worst || gap > worst.gap) worst = { day, part, gap };
    });
  }
  const w = worst as { day: number; part: number; gap: number } | null;
  if (w && w.gap >= 120) {
    out.push({
      key: `gap:${w.day}:${w.part}`,
      text: `${WEEKDAYS[w.day]} ${PARTS[w.part].name} have the most coverage gaps: ${fmtHours(w.gap)} open with nobody scheduled in this period. Check who's available then.`,
    });
  }

  if (i.pendingRequests >= 3) {
    out.push({
      key: 'pending',
      text: `${plural(i.pendingRequests, 'request is', 'requests are')} waiting for a decision.`,
    });
  }

  if (i.unassigned >= 3 && i.unassigned > i.previousUnassigned) {
    out.push({
      key: 'unassigned',
      text: `${plural(i.unassigned, 'published shift has', 'published shifts have')} nobody assigned, up from ${i.previousUnassigned} the period before.`,
    });
  }

  const rated = i.locationCoverage.filter(
    (l): l is { name: string; rate: number } => l.rate !== null,
  );
  if (rated.length >= 2) {
    const lowest = rated.reduce((a, b) => (b.rate < a.rate ? b : a));
    const best = rated.reduce((a, b) => (b.rate > a.rate ? b : a));
    if (best.rate - lowest.rate >= 5) {
      out.push({
        key: `lowest:${lowest.name}`,
        text: `${lowest.name} has the lowest coverage, at ${lowest.rate}% of its opening hours.`,
      });
    }
  }

  if (i.overtimePeople > 0) {
    out.push({
      key: 'overtime',
      text: `${plural(i.overtimePeople, 'person is', 'people are')} scheduled over ${i.thresholdHours} hours in at least one week.`,
    });
  }

  if (i.coverageRate !== null && i.previousCoverageRate !== null) {
    const d = Math.round((i.coverageRate - i.previousCoverageRate) * 10) / 10;
    if (d >= 2) {
      out.push({
        key: 'coverage_up',
        text: `Coverage improved by ${d} percentage points on the period before.`,
      });
    } else if (d <= -2) {
      out.push({
        key: 'coverage_down',
        text: `Coverage dropped by ${-d} percentage points on the period before.`,
      });
    }
  }

  if (i.locationsWithoutHours > 0) {
    out.push({
      key: 'no_hours',
      text: `${plural(i.locationsWithoutHours, 'location has', 'locations have')} no opening hours, so coverage leaves ${i.locationsWithoutHours === 1 ? 'it' : 'them'} out. Set them on the Locations page.`,
    });
  }

  if (!out.length && i.totalShifts < 5) {
    return [
      {
        key: 'too_little',
        text: 'There isn’t enough scheduling in this period for insights yet.',
      },
    ];
  }
  return out.slice(0, 3);
}

/** How many times each weekday (0 = Monday) falls in local days [from, to]. */
export function weekdayCounts(days: number, firstWeekday: number): number[] {
  const counts = new Array<number>(7).fill(Math.floor(days / 7));
  for (let k = 0; k < days % 7; k++) counts[(firstWeekday + k) % 7]++;
  return counts;
}
