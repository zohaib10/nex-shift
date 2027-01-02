import {
  breakdown,
  bucketsOf,
  changePct,
  changePts,
  coverageAt,
  daysIn,
  granularityFor,
  noShows,
  overtimeWeeks,
  previousRange,
  rate,
  scheduledMinutes,
  startingIn,
  weeklyMinutes,
  type CalcLocation,
  type CalcShift,
} from './analytics-calc';
import { buildInsights, weekdayCounts } from './analytics-insights';
import { requestStats } from './analytics-requests';

const NY = 'America/New_York';
const loc = (over: Partial<CalcLocation> = {}): CalcLocation => ({
  id: 'L1',
  name: 'Main',
  tz: 'UTC',
  hours: [],
  ...over,
});
let n = 0;
const shift = (
  startsAt: string,
  endsAt: string,
  over: Partial<CalcShift> = {},
): CalcShift => ({
  id: `s${++n}`,
  locationId: 'L1',
  userId: 'u1',
  positionId: null,
  startsAt: new Date(startsAt),
  endsAt: new Date(endsAt),
  status: 'published',
  noShowAt: null,
  ...over,
});
const map = (...l: CalcLocation[]) => new Map(l.map((x) => [x.id, x]));
const allWeek = (start: number, end: number) =>
  [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
    weekday,
    startMinute: start,
    endMinute: end,
  }));

describe('ranges', () => {
  it('measures days and the period before', () => {
    const r = { from: '2027-01-01', to: '2027-01-30' };
    expect(daysIn(r)).toBe(30);
    expect(previousRange(r)).toEqual({ from: '2026-12-02', to: '2026-12-31' });
  });

  it('buckets by day up to a month, by week beyond, clipping the last', () => {
    expect(granularityFor({ from: '2027-01-01', to: '2027-01-31' })).toBe(
      'day',
    );
    const r = { from: '2027-01-01', to: '2027-01-17' };
    expect(bucketsOf(r, 'week')).toEqual([
      { from: '2027-01-01', to: '2027-01-07' },
      { from: '2027-01-08', to: '2027-01-14' },
      { from: '2027-01-15', to: '2027-01-17' },
    ]);
  });
});

describe('scheduled hours', () => {
  const locs = map(loc({ tz: NY }));
  const day = { from: '2027-01-04', to: '2027-01-04' };

  it('counts only published, assigned shifts', () => {
    const shifts = [
      shift('2027-01-04T14:00:00Z', '2027-01-04T18:00:00Z'),
      shift('2027-01-04T14:00:00Z', '2027-01-04T18:00:00Z', {
        status: 'draft',
      }),
      shift('2027-01-04T14:00:00Z', '2027-01-04T18:00:00Z', {
        status: 'cancelled',
      }),
      shift('2027-01-04T14:00:00Z', '2027-01-04T18:00:00Z', { userId: null }),
      // A no-show was still scheduled.
      shift('2027-01-04T14:00:00Z', '2027-01-04T16:00:00Z', {
        noShowAt: new Date(),
      }),
    ];
    expect(scheduledMinutes(shifts, locs, day)).toBe(6 * 60);
  });

  it('keeps only the part of an overnight shift inside the local range', () => {
    // 10 PM to 6 AM New York time, Jan 4 → 5.
    const s = shift('2027-01-05T03:00:00Z', '2027-01-05T11:00:00Z');
    expect(scheduledMinutes([s], locs, day)).toBe(2 * 60);
    expect(
      scheduledMinutes([s], locs, { from: '2027-01-05', to: '2027-01-05' }),
    ).toBe(6 * 60);
  });

  it('uses half-open days: a shift ending at midnight stays on its day', () => {
    const s = shift('2027-01-05T01:00:00Z', '2027-01-05T05:00:00Z'); // 8 PM–midnight
    expect(
      scheduledMinutes([s], locs, { from: '2027-01-05', to: '2027-01-05' }),
    ).toBe(0);
    expect(startingIn([s], locs, day)).toHaveLength(1);
  });
});

describe('coverage', () => {
  it('merges overlapping people so time counts once, and skips no-shows', () => {
    const l = loc({
      hours: [{ weekday: 0, startMinute: 540, endMinute: 1020 }],
    }); // Mon 9–5
    const shifts = [
      shift('2027-01-04T09:00:00Z', '2027-01-04T13:00:00Z'),
      shift('2027-01-04T11:00:00Z', '2027-01-04T14:00:00Z', { userId: 'u2' }),
      shift('2027-01-04T14:00:00Z', '2027-01-04T17:00:00Z', {
        noShowAt: new Date(),
      }),
      shift('2027-01-04T15:00:00Z', '2027-01-04T16:00:00Z', { userId: null }),
    ];
    const c = coverageAt(l, shifts, { from: '2027-01-04', to: '2027-01-10' });
    expect(c.eligible).toBe(8 * 60); // closed the rest of the week
    expect(c.covered).toBe(5 * 60);
    expect(c.cellEligible[9]).toBe(60);
    expect(c.cellCovered[9]).toBe(60);
    expect(c.cellCovered[14]).toBe(0);
    expect(rate(c.covered, c.eligible)).toBe(62.5);
  });

  it('measures nothing without opening hours', () => {
    const c = coverageAt(loc(), [], { from: '2027-01-04', to: '2027-01-04' });
    expect(c.eligible).toBe(0);
    expect(rate(c.covered, c.eligible)).toBeNull();
  });

  it('counts real minutes across a DST change', () => {
    const l = loc({ tz: NY, hours: allWeek(0, 1440) });
    const spring = coverageAt(l, [], { from: '2027-03-14', to: '2027-03-14' });
    expect(spring.eligible).toBe(23 * 60);
    expect(spring.cellEligible[6 * 24 + 2]).toBe(0); // 2 AM doesn't happen
    const fall = coverageAt(l, [], { from: '2027-11-07', to: '2027-11-07' });
    expect(fall.eligible).toBe(25 * 60);
  });

  it('uses local opening hours', () => {
    // Mon 9–10 AM in New York is 14:00–15:00 UTC in winter.
    const l = loc({
      tz: NY,
      hours: [{ weekday: 0, startMinute: 540, endMinute: 600 }],
    });
    const c = coverageAt(
      l,
      [shift('2027-01-04T14:30:00Z', '2027-01-04T20:00:00Z')],
      { from: '2027-01-04', to: '2027-01-04' },
    );
    expect(c.cellCovered[9]).toBe(30);
    expect(c.cellEligible[9]).toBe(60);
  });
});

describe('counts', () => {
  it('puts each shift in exactly one group', () => {
    const b = breakdown([
      shift('2027-01-04T09:00:00Z', '2027-01-04T10:00:00Z'),
      shift('2027-01-04T09:00:00Z', '2027-01-04T10:00:00Z', {
        noShowAt: new Date(),
      }),
      shift('2027-01-04T09:00:00Z', '2027-01-04T10:00:00Z', { userId: null }),
      shift('2027-01-04T09:00:00Z', '2027-01-04T10:00:00Z', {
        status: 'draft',
        userId: null,
      }),
      shift('2027-01-04T09:00:00Z', '2027-01-04T10:00:00Z', {
        status: 'cancelled',
        userId: null,
      }),
    ]);
    expect(b).toEqual({
      assigned: 2,
      draft: 1,
      open: 1,
      cancelled: 1,
      total: 5,
    });
  });

  it('rates no-shows only among scheduled shifts that have started', () => {
    const now = new Date('2027-01-05T12:00:00Z');
    const r = noShows(
      [
        shift('2027-01-04T09:00:00Z', '2027-01-04T10:00:00Z', {
          noShowAt: now,
        }),
        shift('2027-01-04T09:00:00Z', '2027-01-04T10:00:00Z'),
        shift('2027-01-06T09:00:00Z', '2027-01-06T10:00:00Z'), // future
        shift('2027-01-04T09:00:00Z', '2027-01-04T10:00:00Z', {
          status: 'cancelled',
        }),
        shift('2027-01-04T09:00:00Z', '2027-01-04T10:00:00Z', {
          userId: null,
        }),
      ],
      now,
    );
    expect(r).toEqual({ eligible: 2, noShows: 1 });
  });
});

describe('comparisons', () => {
  it('never divides by zero', () => {
    expect(changePct(10, 0)).toBeNull();
    expect(changePct(12, 10)).toBe(20);
    expect(changePts(null, 50)).toBeNull();
    expect(changePts(94.2, 90.8)).toBe(3.4);
    expect(rate(0, 0)).toBeNull();
  });
});

describe('overtime', () => {
  it('counts weeks over the threshold, per Monday–Sunday week', () => {
    const locs = map(loc());
    const shifts = [0, 1, 2, 3].map((d) =>
      shift(`2027-01-0${4 + d}T08:00:00Z`, `2027-01-0${4 + d}T19:00:00Z`),
    ); // 4 × 11 h = 44 h in the week of Jan 4
    shifts.push(
      shift('2027-01-11T08:00:00Z', '2027-01-11T19:00:00Z', { userId: 'u2' }),
    );
    const weekly = weeklyMinutes(shifts, locs, {
      from: '2027-01-06',
      to: '2027-01-12',
    });
    expect(weekly.get('u1')?.get('2027-01-04')).toBe(44 * 60);
    expect([...overtimeWeeks(weekly, 40)]).toEqual([['u1', 1]]);
  });
});

describe('requests', () => {
  it('rates approvals among decided requests and averages decision time', () => {
    const t = (h: number) => new Date(Date.UTC(2027, 0, 4, h));
    const s = requestStats([
      {
        type: 'time_off',
        status: 'approved',
        createdAt: t(0),
        decidedAt: t(2),
      },
      { type: 'time_off', status: 'denied', createdAt: t(0), decidedAt: t(4) },
      { type: 'swap', status: 'approved', createdAt: t(0), decidedAt: t(6) },
      { type: 'swap', status: 'pending', createdAt: t(0), decidedAt: null },
      {
        type: 'time_change',
        status: 'cancelled',
        createdAt: t(0),
        decidedAt: null,
      },
      { type: 'swap', status: 'declined', createdAt: t(0), decidedAt: null },
    ]);
    expect(s.kpis).toEqual({
      total: 6,
      pending: 1,
      approvalRate: 66.7,
      decided: 3,
      avgDecisionHours: 4,
    });
    expect(s.decisionByType).toEqual([
      { type: 'time_off', avgHours: 3, count: 2 },
      { type: 'time_change', avgHours: null, count: 0 },
      { type: 'swap', avgHours: 6, count: 1 },
    ]);
    expect(requestStats([]).kpis.approvalRate).toBeNull();
  });
});

describe('insights', () => {
  const base = {
    weekdayCounts: weekdayCounts(28, 0),
    coverageRate: null,
    previousCoverageRate: null,
    locationCoverage: [],
    locationsWithoutHours: 0,
    unassigned: 0,
    previousUnassigned: 0,
    pendingRequests: 0,
    overtimePeople: 0,
    thresholdHours: 40,
    totalShifts: 40,
  };

  it('names the weekday and part of day with the most uncovered time', () => {
    const l = loc({ hours: allWeek(480, 1080) });
    // Covered every day 8–6 except Friday afternoons.
    const shifts: CalcShift[] = [];
    for (let d = 4; d <= 31; d++) {
      const day = `2027-01-${String(d).padStart(2, '0')}`;
      const friday = new Date(`${day}T00:00:00Z`).getUTCDay() === 5;
      shifts.push(
        shift(`${day}T08:00:00Z`, `${day}T${friday ? '12' : '18'}:00:00Z`),
      );
    }
    const coverage = coverageAt(l, shifts, {
      from: '2027-01-04',
      to: '2027-01-31',
    });
    const out = buildInsights({ ...base, coverage });
    expect(out[0].key).toBe('gap:4:1');
    expect(out[0].text).toMatch(
      /^Friday afternoons have the most coverage gaps: 20 hours/,
    );
  });

  it('says there is too little data rather than guessing', () => {
    const coverage = coverageAt(loc(), [], {
      from: '2027-01-04',
      to: '2027-01-05',
    });
    expect(
      buildInsights({ ...base, coverage, totalShifts: 1 }).map((i) => i.key),
    ).toEqual(['too_little']);
  });

  it('counts weekdays in a range', () => {
    expect(weekdayCounts(10, 4)).toEqual([1, 1, 1, 1, 2, 2, 2]);
  });
});
