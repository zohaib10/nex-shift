import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { parseAnalyticsQuery } from '../../src/common/parse-analytics-query';
import { zonedToUtc } from '../../src/common/zoned-time';
import {
  AnalyticsService,
  MAX_ANALYTICS_DAYS,
} from '../../src/analytics/analytics.service';
import { OrgAccessService } from '../../src/organizations/org-access.service';
import { makeAiServices, runTool, turn } from './ai-harness';
import { seedClinic, type Clinic } from './fixtures';
import { captureLogs, closePrisma, testPrisma } from './harness';

const TZ = 'America/New_York';
// Mon 2026-06-01 … Sun 2026-06-07; the period before is May 25–31.
const RANGE = { from: '2026-06-01', to: '2026-06-07' };
const at = (day: string, hour: number) => zonedToUtc(day, hour * 60, TZ);

describe('Analytics on real Postgres', () => {
  const db = testPrisma();
  let c: Clinic;
  let analytics: AnalyticsService;

  /**
   * Elm St (loc2) has no shifts in the fixture: give it weekday hours
   * 9–5 and a known week, so every figure can be worked out by hand.
   */
  beforeEach(async () => {
    captureLogs();
    c = await seedClinic(db);
    analytics = new AnalyticsService(db, new OrgAccessService(db));
    await db.locationHours.createMany({
      data: [0, 1, 2, 3, 4].map((weekday) => ({
        locationId: c.loc2.id,
        weekday,
        startMinute: 540,
        endMinute: 1020,
      })),
    });
    const shift = (
      day: string,
      from: number,
      to: number,
      over: { userId?: string | null; status?: string; noShowAt?: Date } = {},
    ) =>
      db.shift.create({
        data: {
          orgId: c.org.id,
          locationId: c.loc2.id,
          userId: over.userId === undefined ? c.staff.id : over.userId,
          startsAt: at(day, from),
          endsAt: at(day, to),
          status: over.status ?? 'published',
          noShowAt: over.noShowAt ?? null,
          createdById: c.owner.id,
        },
      });
    const monday = await shift('2026-06-01', 9, 17);
    await shift('2026-06-02', 9, 13, { noShowAt: at('2026-06-02', 10) });
    await shift('2026-06-03', 9, 17, { userId: null });
    await shift('2026-06-04', 9, 17, { status: 'draft' });
    await shift('2026-06-05', 9, 17, { status: 'cancelled' });
    await shift('2026-05-25', 9, 13);

    const request = (status: string, decidedAfterHours: number | null) =>
      db.shiftRequest.create({
        data: {
          orgId: c.org.id,
          locationId: c.loc2.id,
          type: 'time_off',
          status,
          shiftId: monday.id,
          requesterId: c.staff.id,
          createdAt: at('2026-06-02', 9),
          decidedAt:
            decidedAfterHours === null
              ? null
              : at('2026-06-02', 9 + decidedAfterHours),
        },
      });
    await request('approved', 2);
    await request('denied', 4);
    await request('pending', null);
  });
  afterEach(() => jest.restoreAllMocks());
  afterAll(async () => closePrisma());

  const elm = () => ({ range: RANGE, locationId: c.loc2.id });

  it('works out the overview from the stored shifts', async () => {
    const o = await analytics.overview(c.org.id, c.owner.id, elm());
    expect(o.kpis.scheduledHours).toEqual({
      value: 12,
      previous: 4,
      changePct: 200,
    });
    // 40 open hours; Monday's 8 covered (Tuesday's no-show doesn't cover).
    expect(o.kpis.coverage).toEqual({
      value: 20,
      previous: 10,
      changePts: 10,
      coveredHours: 8,
      operatingHours: 40,
    });
    expect(o.kpis.unassigned).toEqual({ value: 1, previous: 0, change: 1 });
    expect(o.kpis.noShowRate).toMatchObject({
      value: 50,
      noShows: 1,
      eligible: 2,
      previous: 0,
    });
    expect(o.breakdown).toEqual({
      assigned: 2,
      draft: 1,
      open: 1,
      cancelled: 1,
      total: 5,
    });
    expect(o.hoursByPosition).toEqual([
      { id: null, name: 'No position', hours: 12 },
    ]);
    expect(o.hoursOverTime.map((b) => [b.from, b.current, b.previous])).toEqual(
      [
        ['2026-06-01', 8, 4],
        ['2026-06-02', 4, 0],
        ['2026-06-03', 0, 0],
        ['2026-06-04', 0, 0],
        ['2026-06-05', 0, 0],
        ['2026-06-06', 0, 0],
        ['2026-06-07', 0, 0],
      ],
    );
    const monday9 = o.heatmap.find((h) => h.weekday === 0 && h.hour === 9);
    const tuesday9 = o.heatmap.find((h) => h.weekday === 1 && h.hour === 9);
    expect(monday9).toMatchObject({ eligibleMinutes: 60, coveredMinutes: 60 });
    expect(tuesday9).toMatchObject({ eligibleMinutes: 60, coveredMinutes: 0 });
    expect(o.heatmap.some((h) => h.weekday === 5)).toBe(false); // closed
  });

  it('filters by position, including shifts without one', async () => {
    const none = await analytics.overview(c.org.id, c.owner.id, {
      ...elm(),
      positionId: 'none',
    });
    expect(none.kpis.scheduledHours.value).toBe(12);
    const rn = await analytics.overview(c.org.id, c.owner.id, {
      ...elm(),
      positionId: c.rn.id,
    });
    expect(rn.kpis.scheduledHours.value).toBe(0);
    expect(rn.breakdown.total).toBe(0);
  });

  it('reports scheduling by location and the team', async () => {
    const s = await analytics.scheduling(c.org.id, c.owner.id, elm());
    expect(s.counts).toEqual({
      total: 5,
      published: 3,
      draft: 1,
      open: 1,
      cancelled: 1,
    });
    expect(s.locationRows).toEqual([
      {
        id: c.loc2.id,
        name: 'Elm St',
        scheduledHours: 12,
        shifts: 5,
        unassigned: 1,
        coverage: 20,
        uncoveredHours: 32,
      },
    ]);

    const t = await analytics.team(c.org.id, c.owner.id, elm());
    expect(t.kpis).toEqual({
      members: 1,
      scheduledPeople: 1,
      avgHours: 12,
      overtimePeople: 0,
    });
    expect(t.people[0]).toMatchObject({
      id: c.staff.id,
      shifts: 2,
      hours: 12,
      noShows: 1,
      overtimeWeeks: 0,
      locations: ['Elm St'],
    });
  });

  it('rates requests on decided ones only', async () => {
    const r = await analytics.requests(c.org.id, c.owner.id, elm());
    expect(r.kpis).toEqual({
      total: 3,
      pending: 1,
      approvalRate: 50,
      decided: 2,
      avgDecisionHours: 3,
    });
    expect(r.volume.find((v) => v.from === '2026-06-02')?.time_off).toBe(3);
  });

  it('keeps managers to their own locations and staff out', async () => {
    const all = await analytics.overview(c.org.id, c.manager.id, {
      range: RANGE,
    });
    expect(all.locations.map((l) => l.id)).toEqual([c.loc1.id]);
    expect(all.kpis.scheduledHours.value).toBe(0); // Elm St's hours aren't theirs
    await expect(
      analytics.overview(c.org.id, c.manager.id, elm()),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      analytics.team(c.org.id, c.staff.id, { range: RANGE }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      analytics.requests(c.org.id, c.outsider.id, { range: RANGE }),
    ).rejects.toBeInstanceOf(NotFoundException);
    // Another organization's location, even for an owner.
    await expect(
      analytics.overview(c.org.id, c.owner.id, {
        range: RANGE,
        locationId: c.otherLoc.id,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      analytics.overview(c.otherOrg.id, c.owner.id, { range: RANGE }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('refuses ranges over a year and malformed ids', () => {
    expect(() =>
      parseAnalyticsQuery(
        { from: '2026-01-01', to: '2027-01-03' },
        MAX_ANALYTICS_DAYS,
      ),
    ).toThrow(BadRequestException);
    expect(() =>
      parseAnalyticsQuery(
        { from: '2026-01-01', to: '2026-01-02', locationId: 'x' },
        MAX_ANALYTICS_DAYS,
      ),
    ).toThrow(BadRequestException);
  });

  describe('Nia', () => {
    const s = makeAiServices();

    it('answers from the same figures, in scope', async () => {
      const owner = await turn(s, c.owner.id, { orgId: c.org.id }, null);
      const out = await runTool(owner.tools, 'get_analytics', {
        section: 'overview',
        ...RANGE,
        location: 'elm st',
      });
      expect(out).toMatchObject({
        scheduledHours: 12,
        coveragePct: 20,
        openShifts: 1,
        recordedNoShowPct: 50,
      });

      const manager = await turn(
        s,
        c.manager.id,
        { orgId: c.org.id, locationId: c.loc1.id },
        null,
      );
      expect(manager.tools.get_analytics).toBeDefined();
      // A location chat is fixed to its location: no name to switch with.
      const team = await runTool(manager.tools, 'get_analytics', {
        section: 'team',
        ...RANGE,
      });
      expect(team.scheduledPeople).toBe(0);

      const managerWide = await turn(
        s,
        c.manager.id,
        { orgId: c.org.id },
        null,
      );
      const elsewhere = await runTool(managerWide.tools, 'get_analytics', {
        section: 'overview',
        ...RANGE,
        location: 'elm st',
      });
      expect(elsewhere.error).toBeDefined();

      const staff = await turn(
        s,
        c.staff.id,
        { orgId: c.org.id, locationId: c.loc2.id },
        null,
      );
      expect(staff.tools.get_analytics).toBeUndefined();
    });
  });
});
