import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { z } from 'zod';
import { atLeast } from '../ai-access';
import { clip, personName, weeklyHours, when } from '../tools/tool-context';
import { defineAction, type ActionContext } from './action';
import {
  applyWeekChange,
  WEEK_CHANGE_USAGE,
  weekChangeInput,
} from './organization.actions';
import {
  actor,
  clockInput,
  dayInput,
  localWindow,
  ownShift,
  REQUEST_LABEL,
  requestableShift,
  requireOrg,
  visibleRequest,
} from './resolve';

const MAX_DAYS_OFF = 31;

/** Every day from `from` to `to` (YYYY-MM-DD), at most MAX_DAYS_OFF. */
function daysBetween(from: string, to: string): string[] {
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  if (isNaN(start) || isNaN(end)) {
    throw new BadRequestException('Dates must be real days, as YYYY-MM-DD');
  }
  if (end < start) {
    throw new BadRequestException('The last day must be on or after the first');
  }
  const count = (end - start) / 86_400_000 + 1;
  if (count > MAX_DAYS_OFF) {
    throw new BadRequestException(
      `At most ${MAX_DAYS_OFF} days off at once; add longer stretches in parts`,
    );
  }
  return Array.from({ length: count }, (_, i) =>
    new Date(start + i * 86_400_000).toISOString().slice(0, 10),
  );
}

const inOrg = (ctx: ActionContext) => !!ctx.orgId && ctx.accessRole !== 'none';

const reasonInput = z
  .string()
  .max(500)
  .optional()
  .describe('Why, in the person’s words, if they gave a reason');

const myShiftInput = z
  .uuid()
  .describe('One of the person’s own shifts (get_my_shifts)');
const requestIdInput = z.uuid().describe('requestId from list_shift_requests');

export const employeeActions = [
  defineAction({
    name: 'set_my_availability',
    description:
      'change your weekly availability: some days (the rest kept) or the whole week',
    usage: WEEK_CHANGE_USAGE('unavailable'),
    available: () => true,
    input: weekChangeInput('unavailable'),
    args: z.object({
      windows: z.array(
        z.object({
          weekday: z.number().int().min(0).max(6),
          startMinute: z.number().int().min(0).max(1439),
          endMinute: z.number().int().min(1).max(1440),
        }),
      ),
    }),
    async prepare(deps, ctx, input) {
      const current = input.week
        ? []
        : (await deps.availability.getMine(ctx.userId)).windows;
      const windows = applyWeekChange(current, input);
      return {
        args: { windows },
        summary: windows.length
          ? `Set your weekly availability to: ${weeklyHours(windows).join('; ')}. Other days you're unavailable.`
          : 'Mark you unavailable every day of the week.',
      };
    },
    async execute(deps, ctx, args) {
      await deps.availability.setWeekly(ctx.userId, args);
      return {
        result: { windowCount: args.windows.length },
        message: 'Done: your weekly availability is saved.',
      };
    },
  }),

  defineAction({
    name: 'add_day_off',
    description: "add days you can't work: one date, or from date to `to`",
    usage: 'date, to? (last day of a range, up to 31 days), note?',
    available: () => true,
    input: z.object({
      date: dayInput,
      to: dayInput.optional().describe('Last day, for a range of days off'),
      note: z.string().max(200).optional(),
    }),
    args: z.object({
      dates: z.array(z.string()).min(1).max(MAX_DAYS_OFF),
      note: z.string().max(200).nullable(),
    }),
    async prepare(deps, ctx, input) {
      const all = daysBetween(input.date, input.to ?? input.date);
      const have = new Set(
        (await deps.availability.getMine(ctx.userId)).unavailableDates.map(
          (d) => d.date,
        ),
      );
      const dates = all.filter((d) => !have.has(d));
      if (!dates.length) {
        throw new BadRequestException(
          all.length > 1
            ? 'Those days are already days off'
            : "You've already added that date",
        );
      }
      const span =
        dates.length === 1
          ? dates[0]
          : `${dates.length} days, ${dates[0]} to ${dates[dates.length - 1]}`;
      const skipped =
        dates.length < all.length
          ? ` (${all.length - dates.length} already were)`
          : '';
      return {
        args: { dates, note: input.note?.trim() || null },
        summary: `Add ${span} as days you can't work${skipped}${input.note ? ` ("${clip(input.note)}")` : ''}.`,
      };
    },
    async execute(deps, ctx, args) {
      let added = 0;
      for (const date of args.dates) {
        try {
          await deps.availability.addDate(ctx.userId, {
            date,
            note: args.note ?? undefined,
          });
          added++;
        } catch (e) {
          // Added meanwhile (another device): that day is a day off anyway.
          if (!(e instanceof ConflictException)) throw e;
        }
      }
      const what =
        args.dates.length === 1
          ? `${args.dates[0]} is marked as a day off`
          : `${args.dates.length} days off are saved, ${args.dates[0]} to ${args.dates[args.dates.length - 1]}`;
      return {
        result: { dates: args.dates.length, added },
        message: `Done: ${what}. Managers will see ${args.dates.length === 1 ? 'it' : 'them'} when scheduling.`,
      };
    },
  }),

  defineAction({
    name: 'remove_day_off',
    description: 'remove one of your days off',
    usage: 'date',
    available: () => true,
    input: z.object({ date: dayInput }),
    args: z.object({ date: z.string() }),
    async prepare(deps, ctx, input) {
      const mine = await deps.availability.getMine(ctx.userId);
      if (!mine.unavailableDates.some((d) => d.date === input.date)) {
        throw new NotFoundException(`${input.date} isn't one of your days off`);
      }
      return {
        args: { date: input.date },
        summary: `Remove ${input.date} from your days off.`,
      };
    },
    async execute(deps, ctx, args) {
      const mine = await deps.availability.getMine(ctx.userId);
      const row = mine.unavailableDates.find((d) => d.date === args.date);
      if (!row)
        throw new NotFoundException(`${args.date} isn't one of your days off`);
      await deps.availability.removeDate(ctx.userId, row.id);
      return {
        result: { date: args.date },
        message: `Done: ${args.date} is no longer a day off.`,
      };
    },
  }),

  defineAction({
    name: 'request_time_off',
    description: 'ask for time off from your shift',
    usage: 'shiftId, reason?',
    available: inOrg,
    input: z.object({ shiftId: myShiftInput, reason: reasonInput }),
    args: z.object({
      shiftId: z.string(),
      reason: z.string().max(500).nullable(),
    }),
    async prepare(deps, ctx, input) {
      const shift = await requestableShift(deps, ctx, input.shiftId);
      return {
        args: { shiftId: shift.id, reason: input.reason?.trim() || null },
        summary: `Ask a manager for time off from your shift on ${shift.label}${input.reason ? ` (reason: "${clip(input.reason)}")` : ''}.`,
      };
    },
    async execute(deps, ctx, args) {
      const orgId = requireOrg(ctx);
      const created = await deps.requests.create(orgId, ctx.userId, {
        shiftId: args.shiftId,
        type: 'time_off',
        reason: args.reason ?? undefined,
      });
      return {
        result: { requestId: created.id },
        message:
          'Done: your time-off request is sent to your manager. You’ll hear back when they answer.',
      };
    },
  }),

  defineAction({
    name: 'request_time_change',
    description: "ask to change your shift's times (same day)",
    usage: 'shiftId, start, end, reason?',
    available: inOrg,
    input: z.object({
      shiftId: myShiftInput,
      start: clockInput,
      end: clockInput,
      reason: reasonInput,
    }),
    args: z.object({
      shiftId: z.string(),
      startsAt: z.iso.datetime(),
      endsAt: z.iso.datetime(),
      reason: z.string().max(500).nullable(),
    }),
    async prepare(deps, ctx, input) {
      const shift = await requestableShift(deps, ctx, input.shiftId);
      const t = localWindow(shift.localDate, input.start, input.end, shift.tz);
      const w = when(t.startsAt, t.endsAt, shift.tz);
      return {
        args: {
          shiftId: shift.id,
          startsAt: t.startsAt.toISOString(),
          endsAt: t.endsAt.toISOString(),
          reason: input.reason?.trim() || null,
        },
        summary: `Ask a manager to change your shift on ${shift.label} to ${w.time}${input.reason ? ` (reason: "${clip(input.reason)}")` : ''}.`,
      };
    },
    async execute(deps, ctx, args) {
      const orgId = requireOrg(ctx);
      const created = await deps.requests.create(orgId, ctx.userId, {
        shiftId: args.shiftId,
        type: 'time_change',
        startsAt: args.startsAt,
        endsAt: args.endsAt,
        reason: args.reason ?? undefined,
      });
      return {
        result: { requestId: created.id },
        message: 'Done: your time-change request is sent to your manager.',
      };
    },
  }),

  defineAction({
    name: 'request_shift_swap',
    description: 'ask a coworker to swap (targetShiftId from get_swap_options)',
    usage: 'shiftId, targetShiftId, reason?',
    available: inOrg,
    input: z.object({
      shiftId: myShiftInput,
      targetShiftId: z
        .uuid()
        .describe('The coworker’s shift, from get_swap_options'),
      reason: reasonInput,
    }),
    args: z.object({
      shiftId: z.string(),
      targetShiftId: z.string(),
      reason: z.string().max(500).nullable(),
    }),
    async prepare(deps, ctx, input) {
      const orgId = requireOrg(ctx);
      const shift = await ownShift(deps, ctx, input.shiftId);
      const options = await deps.requests.swapOptions(
        orgId,
        ctx.userId,
        shift.id,
      );
      const target = options.find((o) => o.shift.id === input.targetShiftId);
      if (!target) {
        throw new NotFoundException(
          "That shift isn't one this shift can be swapped for",
        );
      }
      const theirs = when(target.shift.startsAt, target.shift.endsAt, shift.tz);
      return {
        args: {
          shiftId: shift.id,
          targetShiftId: target.shift.id,
          reason: input.reason?.trim() || null,
        },
        summary: `Ask ${personName(target.shift.user) ?? 'your coworker'} to swap your shift on ${shift.label} for theirs on ${theirs.day}, ${theirs.time}. They agree first, then a manager approves.`,
      };
    },
    async execute(deps, ctx, args) {
      const orgId = requireOrg(ctx);
      const created = await deps.requests.create(orgId, ctx.userId, {
        shiftId: args.shiftId,
        type: 'swap',
        targetShiftId: args.targetShiftId,
        reason: args.reason ?? undefined,
      });
      return {
        result: { requestId: created.id },
        message: 'Done: your swap request is sent to your coworker.',
      };
    },
  }),

  defineAction({
    name: 'respond_to_swap',
    description: 'agree to or turn down a swap asked of you',
    usage: 'requestId, accept (true|false)',
    available: inOrg,
    input: z.object({ requestId: requestIdInput, accept: z.boolean() }),
    args: z.object({ requestId: z.string(), accept: z.boolean() }),
    async prepare(deps, ctx, input) {
      const r = await visibleRequest(deps, ctx, input.requestId);
      if (
        r.type !== 'swap' ||
        r.status !== 'awaiting_coworker' ||
        r.targetUser?.id !== ctx.userId
      ) {
        throw new BadRequestException(
          "That isn't a swap waiting on your answer",
        );
      }
      return {
        args: { requestId: r.id, accept: input.accept },
        summary: `${input.accept ? 'Agree to' : 'Turn down'} ${personName(r.requester) ?? 'your coworker'}'s swap request${input.accept ? ' (it then goes to a manager to approve)' : ''}.`,
      };
    },
    async execute(deps, ctx, args) {
      const orgId = requireOrg(ctx);
      await deps.requests.respond(
        orgId,
        await actor(deps, ctx.userId),
        args.requestId,
        args.accept,
      );
      return {
        result: { requestId: args.requestId, accepted: args.accept },
        message: args.accept
          ? 'Done: you agreed to the swap. A manager will approve or deny it.'
          : 'Done: you turned the swap down.',
      };
    },
  }),

  defineAction({
    name: 'respond_to_shift',
    description: 'accept or decline your shift awaiting your answer',
    usage: 'shiftId, accept (true|false)',
    available: inOrg,
    input: z.object({ shiftId: myShiftInput, accept: z.boolean() }),
    args: z.object({ shiftId: z.string(), accept: z.boolean() }),
    async prepare(deps, ctx, input) {
      const shift = await ownShift(deps, ctx, input.shiftId);
      if (shift.status !== 'published' || shift.responseStatus !== 'pending') {
        throw new BadRequestException("That shift doesn't need your answer");
      }
      return {
        args: { shiftId: shift.id, accept: input.accept },
        summary: input.accept
          ? `Accept your shift on ${shift.label}.`
          : `Decline your shift on ${shift.label}. It becomes an open shift and your manager is told.`,
      };
    },
    async execute(deps, ctx, args) {
      const orgId = requireOrg(ctx);
      await deps.shifts.respond(orgId, ctx.userId, args.shiftId, args.accept);
      return {
        result: { shiftId: args.shiftId, accepted: args.accept },
        message: args.accept
          ? 'Done: you accepted the shift.'
          : 'Done: you declined the shift, and your manager has been told.',
      };
    },
  }),

  defineAction({
    name: 'cancel_my_request',
    description: 'withdraw your unanswered request',
    usage: 'requestId',
    available: inOrg,
    input: z.object({ requestId: requestIdInput }),
    args: z.object({ requestId: z.string() }),
    async prepare(deps, ctx, input) {
      const r = await visibleRequest(deps, ctx, input.requestId);
      if (
        r.requester.id !== ctx.userId ||
        !['awaiting_coworker', 'pending'].includes(r.status)
      ) {
        throw new BadRequestException("That isn't an open request of yours");
      }
      return {
        args: { requestId: r.id },
        summary:
          `Withdraw your ${REQUEST_LABEL[r.type] ?? ''} request.`.replace(
            '  ',
            ' ',
          ),
      };
    },
    async execute(deps, ctx, args) {
      const orgId = requireOrg(ctx);
      await deps.requests.cancel(orgId, ctx.userId, args.requestId);
      return {
        result: { requestId: args.requestId },
        message: 'Done: your request is withdrawn.',
      };
    },
  }),

  defineAction({
    name: 'decide_request',
    description: 'managers: approve or deny a pending request',
    usage: 'requestId, approve (true|false), note?',
    available: (ctx) => !!ctx.orgId && atLeast(ctx.accessRole, 'manager'),
    input: z.object({
      requestId: requestIdInput,
      approve: z.boolean(),
      note: z
        .string()
        .max(500)
        .optional()
        .describe('A note to the requester, if the manager gave one'),
    }),
    args: z.object({
      requestId: z.string(),
      approve: z.boolean(),
      note: z.string().max(500).nullable(),
    }),
    async prepare(deps, ctx, input) {
      const orgId = requireOrg(ctx);
      const r = await visibleRequest(deps, ctx, input.requestId);
      await deps.access.assertCanManageLocation(
        orgId,
        r.locationId,
        ctx.userId,
      );
      if (r.status !== 'pending') {
        throw new BadRequestException(
          r.status === 'awaiting_coworker'
            ? 'This swap is still waiting on the coworker'
            : 'This request has already been answered',
        );
      }
      const tz =
        (
          await deps.prisma.location.findFirst({
            where: { id: r.locationId, orgId },
            select: { timezone: true },
          })
        )?.timezone || 'UTC';
      const w = when(r.shift.startsAt, r.shift.endsAt, tz);
      return {
        args: {
          requestId: r.id,
          approve: input.approve,
          note: input.note?.trim() || null,
        },
        summary: `${input.approve ? 'Approve' : 'Deny'} ${personName(r.requester) ?? 'the person'}'s ${REQUEST_LABEL[r.type] ?? ''} request for the shift on ${w.day}, ${w.time}${input.note ? `, with the note "${clip(input.note)}"` : ''}.${input.approve && r.type !== 'time_change' ? ' The shift changes hands (or opens up) right away.' : ''}`,
      };
    },
    async execute(deps, ctx, args) {
      const orgId = requireOrg(ctx);
      await deps.requests.decide(
        orgId,
        await actor(deps, ctx.userId),
        args.requestId,
        {
          approve: args.approve,
          note: args.note ?? undefined,
        },
      );
      return {
        result: { requestId: args.requestId, approved: args.approve },
        message: `Done: the request is ${args.approve ? 'approved' : 'denied'}, and the requester has been told.`,
      };
    },
  }),
];
