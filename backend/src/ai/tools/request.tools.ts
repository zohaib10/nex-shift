import type { ToolSet } from 'ai';
import { z } from 'zod';
import { OPEN_REQUEST_STATUSES } from '../../shifts/shift-request';
import { locationLabels, type AiToolDeps } from './tool-deps';
import {
  aiTool,
  capped,
  clip,
  personName,
  when,
  type AiToolContext,
} from './tool-context';

/** Shift requests (time off, time change, swap) and swap options. */
export function requestTools(deps: AiToolDeps, ctx: AiToolContext): ToolSet {
  return {
    list_shift_requests: aiTool(ctx, 'list_shift_requests', {
      description:
        'Time off, time change and swap requests the person made, was asked, or (managers) must decide. awaitingYou marks theirs to answer.',
      inputSchema: z.object({
        status: z
          .enum(['open', 'all'])
          .default('open')
          .describe('open = still waiting on a coworker or a manager'),
      }),
      execute: async ({ status }) => {
        const [requests, managed] = await Promise.all([
          deps.requests.list(
            ctx.orgId,
            ctx.userId,
            ctx.locationId ?? undefined,
          ),
          deps.access.managedLocationIds(ctx.orgId, ctx.userId, ctx.orgRole),
        ]);
        const picked = requests.filter(
          (r) =>
            status === 'all' ||
            (OPEN_REQUEST_STATUSES as readonly string[]).includes(r.status),
        );
        const place = await locationLabels(
          deps,
          ctx.orgId,
          picked.map((r) => r.locationId),
        );
        const rows = picked.map((r) => {
          const { name, timezone } = place(r.locationId);
          const mine = r.requester.id === ctx.userId;
          const awaitingYou =
            (r.status === 'awaiting_coworker' &&
              r.targetUser?.id === ctx.userId) ||
            (r.status === 'pending' && !mine && managed.includes(r.locationId));
          return {
            requestId: r.id,
            type: r.type,
            status: r.status,
            requestedBy: mine ? 'you' : personName(r.requester),
            ...(awaitingYou ? { awaitingYou: true } : {}),
            ...(ctx.locationId ? {} : { location: name }),
            shift: {
              ...when(r.shift.startsAt, r.shift.endsAt, timezone),
              position: r.shift.position?.name ?? null,
            },
            ...(r.proposedStartsAt && r.proposedEndsAt
              ? {
                  proposedTime: when(
                    r.proposedStartsAt,
                    r.proposedEndsAt,
                    timezone,
                  ).time,
                }
              : {}),
            ...(r.targetShift
              ? {
                  swapFor: {
                    with: personName(r.targetUser),
                    ...when(
                      r.targetShift.startsAt,
                      r.targetShift.endsAt,
                      timezone,
                    ),
                  },
                }
              : {}),
            ...(r.reason ? { reason: clip(r.reason) } : {}),
            ...(r.decidedBy ? { decidedBy: personName(r.decidedBy) } : {}),
            ...(r.decisionNote ? { decisionNote: clip(r.decisionNote) } : {}),
          };
        });
        return capped(rows);
      },
    }),

    get_swap_options: aiTool(ctx, 'get_swap_options', {
      description:
        "Coworkers' shifts one of the person's shifts could be swapped for.",
      inputSchema: z.object({
        shiftId: z.uuid().describe('One of the person’s own shifts'),
      }),
      execute: async ({ shiftId }) => {
        const options = await deps.requests.swapOptions(
          ctx.orgId,
          ctx.userId,
          shiftId,
        );
        const place = await locationLabels(
          deps,
          ctx.orgId,
          options.map((o) => o.shift.locationId),
        );
        return capped(
          options.map((o) => ({
            shiftId: o.shift.id,
            with: personName(o.shift.user),
            ...when(
              o.shift.startsAt,
              o.shift.endsAt,
              place(o.shift.locationId).timezone,
            ),
            position: o.shift.position?.name ?? null,
            ...(o.youUnavailable ? { outsideYourAvailability: true } : {}),
            ...(o.theyUnavailable ? { outsideTheirAvailability: true } : {}),
          })),
        );
      },
    }),
  };
}
