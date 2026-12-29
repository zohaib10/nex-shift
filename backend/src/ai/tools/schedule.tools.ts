import type { ToolSet } from 'ai';
import { z } from 'zod';
import { VISIBLE_TO_STAFF, type ShiftStatus } from '../../shifts/shift-status';
import { atLeast } from '../ai-access';
import { locationLabels, type AiToolDeps } from './tool-deps';
import {
  aiTool,
  capped,
  clip,
  dayRange,
  dayRangeInput,
  personName,
  when,
  type AiToolContext,
} from './tool-context';

type ListedShift = Awaited<ReturnType<AiToolDeps['shifts']['list']>>[number];

/** A shift as the model sees it: what a person would read on the schedule. */
function shiftRow(
  s: ListedShift,
  place: { name: string; timezone: string },
  opts: { withLocation: boolean; withAssignee: boolean },
) {
  const openRequest = s.requests[0] ?? s.swapRequests[0];
  return {
    shiftId: s.id,
    ...when(s.startsAt, s.endsAt, place.timezone),
    ...(opts.withLocation ? { location: place.name } : {}),
    position: s.position?.name ?? null,
    ...(opts.withAssignee
      ? { assignee: personName(s.user) ?? 'Open (unassigned)' }
      : {}),
    status: s.status,
    ...(s.responseStatus === 'pending' ? { awaitingAssigneeAnswer: true } : {}),
    ...(s.responseStatus === 'declined' && s.declinedBy
      ? { declinedBy: personName(s.declinedBy) }
      : {}),
    ...(s.noShowAt ? { noShow: true } : {}),
    ...(openRequest ? { openRequest: openRequest.type } : {}),
    ...(s.notes ? { notes: clip(s.notes) } : {}),
  };
}

export function scheduleTools(deps: AiToolDeps, ctx: AiToolContext): ToolSet {
  const tools: ToolSet = {
    get_my_shifts: aiTool(ctx, 'get_my_shifts', {
      description:
        "The person's own published/cancelled shifts between two days, with total hours. awaitingAssigneeAnswer = they must accept or decline.",
      inputSchema: z.object(dayRangeInput),
      execute: async (input) => {
        const range = dayRange(input, ctx.timezone);
        const shifts = await deps.shifts.list(
          ctx.orgId,
          ctx.userId,
          range.window,
          ctx.locationId ?? undefined,
        );
        const mine = shifts.filter(
          (s) =>
            s.userId === ctx.userId &&
            VISIBLE_TO_STAFF.includes(s.status as ShiftStatus),
        );
        const place = await locationLabels(
          deps,
          ctx.orgId,
          mine.map((s) => s.locationId),
        );
        const rows = mine
          .map((s) =>
            shiftRow(s, place(s.locationId), {
              withLocation: !ctx.locationId,
              withAssignee: false,
            }),
          )
          .filter((r) => r.date >= range.from && r.date <= range.to);
        const inRange = mine.filter((s) => {
          const d = when(s.startsAt, s.endsAt, place(s.locationId).timezone);
          return d.date >= range.from && d.date <= range.to;
        });
        const hours = inRange
          .filter((s) => s.status === 'published')
          .reduce((n, s) => n + (+s.endsAt - +s.startsAt) / 3.6e6, 0);
        return {
          from: range.from,
          to: range.to,
          scheduledHours: Math.round(hours * 10) / 10,
          ...capped(rows),
        };
      },
    }),
  };

  if (ctx.locationId && atLeast(ctx.accessRole, 'manager')) {
    const locationId = ctx.locationId;
    tools.get_location_schedule = aiTool(ctx, 'get_location_schedule', {
      description:
        'Managers: every shift here between two days (drafts and open shifts too), with a summary.',
      inputSchema: z.object({
        ...dayRangeInput,
        only: z
          .enum(['all', 'open', 'draft', 'published', 'awaiting_answer'])
          .default('all')
          .describe(
            'open = no one assigned; awaiting_answer = the assignee still has to accept a shift outside their availability',
          ),
      }),
      execute: async (input) => {
        // Without this, list() would quietly return only their own shifts.
        await deps.access.assertCanManageLocation(
          ctx.orgId,
          locationId,
          ctx.userId,
        );
        const range = dayRange(input, ctx.timezone);
        const shifts = await deps.shifts.list(
          ctx.orgId,
          ctx.userId,
          range.window,
          locationId,
        );
        const inRange = shifts
          .map((s) => ({
            s,
            row: shiftRow(
              s,
              { name: '', timezone: ctx.timezone },
              { withLocation: false, withAssignee: true },
            ),
          }))
          .filter(({ row }) => row.date >= range.from && row.date <= range.to);
        const live = inRange.filter(({ s }) => s.status !== 'cancelled');
        const picked = inRange.filter(({ s }) => {
          switch (input.only) {
            case 'open':
              return !s.userId && s.status !== 'cancelled';
            case 'draft':
            case 'published':
              return s.status === input.only;
            case 'awaiting_answer':
              return s.responseStatus === 'pending';
            default:
              return true;
          }
        });
        return {
          from: range.from,
          to: range.to,
          summary: {
            shifts: live.length,
            open: live.filter(({ s }) => !s.userId).length,
            drafts: live.filter(({ s }) => s.status === 'draft').length,
          },
          ...capped(picked.map(({ row }) => row)),
        };
      },
    });
  }

  return tools;
}
