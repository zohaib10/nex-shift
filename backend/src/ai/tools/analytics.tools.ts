import type { ToolSet } from 'ai';
import { z } from 'zod';
import { addDays, dateKeyIn } from '../../common/zoned-time';
import { MAX_ANALYTICS_DAYS } from '../../analytics/analytics.service';
import { atLeast } from '../ai-access';
import { namedLocationContext } from './named-location';
import type { AiToolDeps } from './tool-deps';
import { aiTool, type AiToolContext } from './tool-context';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TOP = 5;

/**
 * Read-only workforce analytics for managers, admins and owners: the same
 * AnalyticsService (and access check) as the Analytics page, trimmed to a
 * compact summary so it costs few tokens. In a location chat it covers that
 * location; in an organization-wide chat every location the person manages,
 * or one by name.
 */
export function analyticsTools(deps: AiToolDeps, ctx: AiToolContext): ToolSet {
  if (!atLeast(ctx.accessRole, 'manager')) return {};
  return {
    get_analytics: aiTool(ctx, 'get_analytics', {
      description:
        'Managers: scheduled hours, coverage %, open shifts, no-shows, busiest people, request approval. Over past or future days (default last 30).',
      inputSchema: z.object({
        section: z
          .enum(['overview', 'scheduling', 'team', 'requests'])
          .describe(
            'overview: totals; scheduling: by location; team: by person; requests',
          ),
        from: z.string().regex(DAY).optional().describe('YYYY-MM-DD'),
        to: z.string().regex(DAY).optional().describe('YYYY-MM-DD, inclusive'),
        ...(ctx.locationId
          ? {}
          : {
              location: z
                .string()
                .optional()
                .describe('Location name; default all you manage'),
            }),
      }),
      execute: async (input) => {
        const today = dateKeyIn(new Date(), ctx.timezone);
        const to = input.to ?? (input.from ? addDays(input.from, 29) : today);
        const from = input.from ?? addDays(to, -29);
        if (to < from || addDays(from, MAX_ANALYTICS_DAYS) < to) {
          return { error: 'Use a range of up to a year, from before to.' };
        }
        let locationId = ctx.locationId ?? undefined;
        const named = (input as { location?: string }).location;
        if (!locationId && named) {
          locationId = (await namedLocationContext(deps, ctx, named))
            .locationId!;
        }
        const q = { range: { from, to }, locationId };
        const a = deps.analytics;
        switch (input.section) {
          case 'overview': {
            const o = await a.overview(ctx.orgId, ctx.userId, q);
            const k = o.kpis;
            return {
              from,
              to,
              scheduledHours: k.scheduledHours.value,
              previousPeriodHours: k.scheduledHours.previous,
              coveragePct: k.coverage.value ?? 'no opening hours set',
              previousCoveragePct: k.coverage.previous,
              openShifts: k.unassigned.value,
              recordedNoShowPct: k.noShowRate.value,
              shifts: o.breakdown,
              topPositions: o.hoursByPosition.slice(0, TOP),
              insights: o.insights.map((i) => i.text),
            };
          }
          case 'scheduling': {
            const s = await a.scheduling(ctx.orgId, ctx.userId, q);
            return {
              from,
              to,
              counts: s.counts,
              locations: s.locationRows.map((l) => ({
                name: l.name,
                hours: l.scheduledHours,
                openShifts: l.unassigned,
                coveragePct: l.coverage,
                uncoveredHours: l.uncoveredHours,
              })),
              availabilityConflictsNext14Days: s.conflicts.total,
            };
          }
          case 'team': {
            const t = await a.team(ctx.orgId, ctx.userId, q);
            return {
              from,
              to,
              ...t.kpis,
              note: `Scheduled hours, not hours worked; overtime means over ${t.thresholdHours} scheduled hours in a week.`,
              mostHours: t.people
                .filter((p) => p.hours > 0)
                .slice(0, TOP)
                .map((p) => ({
                  name: p.name,
                  hours: p.hours,
                  shifts: p.shifts,
                  ...(p.overtimeWeeks
                    ? { overtimeWeeks: p.overtimeWeeks }
                    : {}),
                })),
              mostNoShows: t.people
                .filter((p) => p.noShows > 0)
                .sort((x, y) => y.noShows - x.noShows)
                .slice(0, TOP)
                .map((p) => ({ name: p.name, noShows: p.noShows })),
            };
          }
          case 'requests': {
            const r = await a.requests(ctx.orgId, ctx.userId, q);
            return {
              from,
              to,
              ...r.kpis,
              byType: r.byType,
              byStatus: r.byStatus,
            };
          }
        }
      },
    }),
  };
}
