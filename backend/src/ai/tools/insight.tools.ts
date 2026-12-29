import { NotFoundException } from '@nestjs/common';
import type { ToolSet } from 'ai';
import { z } from 'zod';
import { conflictsWithAvailability } from '../../availability/availability-check';
import { findOverlap } from '../../shifts/shift-checks';
import { atLeast } from '../ai-access';
import { coverageGaps } from './coverage';
import type { AiToolDeps } from './tool-deps';
import {
  aiTool,
  capped,
  dayRange,
  dayRangeInput,
  personName,
  weeklyHours,
  when,
  type AiToolContext,
} from './tool-context';

const hoursOf = (s: { startsAt: Date; endsAt: Date }) =>
  (s.endsAt.getTime() - s.startsAt.getTime()) / 3.6e6;
const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Questions answered from the schedule rather than listed off it: coverage
 * gaps, conflicts, hours, who could cover a shift, the organization itself.
 * Built on the same services and checks as the schedule (shifts.list,
 * roster, availability.forLocation, findOverlap).
 */
export function insightTools(deps: AiToolDeps, ctx: AiToolContext): ToolSet {
  const tools: ToolSet = {
    get_organization_info: aiTool(ctx, 'get_organization_info', {
      description:
        "The organization: industry, the person's role, the locations they see (role, address, opening hours) and job positions.",
      inputSchema: z.object({}),
      execute: async () => {
        // The same query as GET /organizations/mine: admins see every location.
        const orgs = await deps.organizations.getUserOrgs(ctx.userId);
        const org = orgs.find((o) => o.id === ctx.orgId);
        if (!org) throw new NotFoundException('Organization not found');
        const positions = await deps.positions.list(ctx.orgId);
        const members = atLeast(ctx.accessRole, 'admin')
          ? (await deps.members.listMembers(ctx.orgId)).length
          : undefined;
        return {
          name: org.name,
          industry: org.typeOther || org.type,
          yourRole: org.role,
          ...(members !== undefined ? { members } : {}),
          positions: positions.map((p) => p.name),
          ...capped(
            org.locations.map((l) => ({
              name: l.name,
              yourRole: l.role,
              ...(l.id === ctx.locationId ? { current: true } : {}),
              address: [l.address, l.city, l.state, l.zip]
                .filter(Boolean)
                .join(', '),
              timezone: l.timezone,
              openingHours: l.hours.length ? weeklyHours(l.hours) : 'Not set',
            })),
          ),
        };
      },
    }),
  };

  if (!ctx.locationId || !atLeast(ctx.accessRole, 'manager')) return tools;
  const locationId = ctx.locationId;
  const tz = ctx.timezone;

  /** Access checked, then this location's shifts in the range (local dates). */
  async function shiftsIn(input: { from?: string; to?: string }) {
    await deps.access.assertCanManageLocation(
      ctx.orgId,
      locationId,
      ctx.userId,
    );
    const range = dayRange(input, tz);
    const shifts = await deps.shifts.list(
      ctx.orgId,
      ctx.userId,
      range.window,
      locationId,
    );
    return {
      range,
      shifts: shifts.filter((s) => {
        const d = when(s.startsAt, s.endsAt, tz).date;
        return d >= range.from && d <= range.to;
      }),
    };
  }

  tools.get_coverage_gaps = aiTool(ctx, 'get_coverage_gaps', {
    description:
      'Managers: open hours here with nobody on a published shift, between two days (from now).',
    inputSchema: z.object(dayRangeInput),
    execute: async (input) => {
      const { range, shifts } = await shiftsIn(input);
      const orgs = await deps.organizations.getUserOrgs(ctx.userId);
      const location = orgs
        .find((o) => o.id === ctx.orgId)
        ?.locations.find((l) => l.id === locationId);
      if (!location) throw new NotFoundException('Location not found');
      if (!location.hours.length) {
        return {
          from: range.from,
          to: range.to,
          gaps: [],
          note: 'This location has no opening hours yet, so coverage can’t be measured. Set them first.',
        };
      }
      const gaps = coverageGaps(location.hours, shifts, {
        from: range.from,
        to: range.to,
        tz,
        notBefore: new Date(),
      });
      const live = shifts.filter((s) => s.status !== 'cancelled');
      return {
        from: range.from,
        to: range.to,
        totalGapHours: round1(
          gaps.reduce(
            (n, g) => n + hoursOf({ startsAt: g.start, endsAt: g.end }),
            0,
          ),
        ),
        openShifts: live.filter((s) => !s.userId).length,
        draftShifts: live.filter((s) => s.status === 'draft').length,
        ...capped(
          gaps.map((g) => ({
            ...when(g.start, g.end, tz),
            hours: round1(hoursOf({ startsAt: g.start, endsAt: g.end })),
          })),
        ),
      };
    },
  });

  tools.get_schedule_conflicts = aiTool(ctx, 'get_schedule_conflicts', {
    description:
      'Managers: double-bookings, shifts outside availability or position, and unanswered shifts here between two days.',
    inputSchema: z.object(dayRangeInput),
    execute: async (input) => {
      const { range, shifts } = await shiftsIn(input);
      const assigned = shifts.filter(
        (s) => s.userId && s.status !== 'cancelled',
      );
      const [roster, availability] = await Promise.all([
        deps.shifts.roster(ctx.orgId, locationId),
        deps.availability.forLocation(
          ctx.orgId,
          locationId,
          range.from,
          range.to,
        ),
      ]);
      const team = new Map(roster.map((p) => [p.userId, p]));
      const avail = new Map(availability.map((a) => [a.userId, a]));
      const label = (s: (typeof assigned)[number]) => {
        const w = when(s.startsAt, s.endsAt, tz);
        return `${w.day}, ${w.time}`;
      };
      const out: Record<string, unknown>[] = [];

      const byPerson = new Map<string, typeof assigned>();
      for (const s of assigned) {
        byPerson.set(s.userId!, [...(byPerson.get(s.userId!) ?? []), s]);
      }
      for (const list of byPerson.values()) {
        const sorted = [...list].sort((a, b) => +a.startsAt - +b.startsAt);
        for (let i = 1; i < sorted.length; i++) {
          if (sorted[i].startsAt < sorted[i - 1].endsAt) {
            out.push({
              problem: 'double_booked',
              person: personName(sorted[i].user),
              shifts: [label(sorted[i - 1]), label(sorted[i])],
            });
          }
        }
      }
      for (const s of assigned) {
        const person = personName(s.user);
        const member = team.get(s.userId!);
        if (!member) {
          out.push({ problem: 'not_on_team', person, shift: label(s) });
          continue;
        }
        if (
          s.positionId &&
          !member.positions.some((p) => p.id === s.positionId)
        ) {
          out.push({
            problem: 'missing_position',
            person,
            shift: label(s),
            position: s.position?.name,
          });
        }
        const a = avail.get(s.userId!);
        if (
          a &&
          conflictsWithAvailability(
            {
              isSet: a.isSet,
              windows: a.windows,
              dates: a.unavailableDates.map((d) => d.date),
            },
            s.startsAt,
            s.endsAt,
            tz,
          )
        ) {
          out.push({
            problem: 'outside_availability',
            person,
            shift: label(s),
          });
        }
        if (s.responseStatus === 'pending') {
          out.push({
            problem: 'awaiting_assignee_answer',
            person,
            shift: label(s),
          });
        }
      }
      return {
        from: range.from,
        to: range.to,
        conflicts: out.length,
        ...capped(out),
      };
    },
  });

  tools.get_team_hours = aiTool(ctx, 'get_team_hours', {
    description:
      'Managers: scheduled hours per person here between two days (published and draft).',
    inputSchema: z.object({
      ...dayRangeInput,
      name: z.string().max(100).optional().describe('Part of a person’s name'),
    }),
    execute: async (input) => {
      const { range, shifts } = await shiftsIn(input);
      const roster = await deps.shifts.roster(ctx.orgId, locationId);
      const filter = input.name?.trim().toLowerCase();
      const rows = roster
        .map((p) => {
          const theirs = shifts.filter(
            (s) => s.userId === p.userId && s.status !== 'cancelled',
          );
          const sum = (status: string) =>
            round1(
              theirs
                .filter((s) => s.status === status)
                .reduce((n, s) => n + hoursOf(s), 0),
            );
          return {
            name: personName(p) ?? '',
            publishedHours: sum('published'),
            draftHours: sum('draft'),
            shifts: theirs.length,
          };
        })
        .filter((r) => !filter || r.name.toLowerCase().includes(filter))
        .sort(
          (a, b) =>
            b.publishedHours + b.draftHours - (a.publishedHours + a.draftHours),
        );
      return { from: range.from, to: range.to, ...capped(rows) };
    },
  });

  tools.find_shift_cover = aiTool(ctx, 'find_shift_cover', {
    description:
      'Managers: who could work a shift here (holds its position, free then), with availability.',
    inputSchema: z.object({
      shiftId: z.uuid().describe('shiftId from get_location_schedule'),
    }),
    execute: async ({ shiftId }) => {
      await deps.access.assertCanManageLocation(
        ctx.orgId,
        locationId,
        ctx.userId,
      );
      const shift = await deps.prisma.shift.findFirst({
        where: { id: shiftId, orgId: ctx.orgId, locationId },
        select: {
          id: true,
          userId: true,
          positionId: true,
          startsAt: true,
          endsAt: true,
          status: true,
          position: { select: { name: true } },
        },
      });
      if (!shift || shift.status === 'cancelled') {
        throw new NotFoundException('Shift not found at this location');
      }
      const day = when(shift.startsAt, shift.endsAt, tz).date;
      const [roster, availability] = await Promise.all([
        deps.shifts.roster(ctx.orgId, locationId),
        deps.availability.forLocation(ctx.orgId, locationId, day, day),
      ]);
      const avail = new Map(availability.map((a) => [a.userId, a]));
      const qualified = roster.filter(
        (p) =>
          p.userId !== shift.userId &&
          (!shift.positionId ||
            p.positions.some((x) => x.id === shift.positionId)),
      );
      const checked = await Promise.all(
        qualified.map(async (p) => {
          const busy = await findOverlap(deps.prisma, {
            orgId: ctx.orgId,
            userId: p.userId,
            startsAt: shift.startsAt,
            endsAt: shift.endsAt,
            excludeIds: [shift.id],
          });
          if (busy) return null;
          const a = avail.get(p.userId);
          const dayOff = !!a?.unavailableDates.some((d) => d.date === day);
          const outside =
            !!a &&
            conflictsWithAvailability(
              {
                isSet: a.isSet,
                windows: a.windows,
                dates: a.unavailableDates.map((d) => d.date),
              },
              shift.startsAt,
              shift.endsAt,
              tz,
            );
          return {
            name: personName(p) ?? '',
            ...(dayOff ? { dayOff: true } : {}),
            ...(outside ? { outsideAvailability: true } : {}),
          };
        }),
      );
      const free = checked
        .filter((c) => c !== null)
        .sort(
          (a, b) =>
            Number(!!a.outsideAvailability) - Number(!!b.outsideAvailability),
        );
      const w = when(shift.startsAt, shift.endsAt, tz);
      return {
        shift: { ...w, position: shift.position?.name ?? null },
        notQualified:
          roster.filter((p) => p.userId !== shift.userId).length -
          qualified.length,
        alreadyWorking: qualified.length - free.length,
        note: 'Assigning someone outside their availability asks them to accept the shift first.',
        ...capped(free),
      };
    },
  });

  return tools;
}
