import { BadRequestException, HttpException } from '@nestjs/common';
import { z } from 'zod';
import { addDays, dateKeyIn, zonedToUtc } from '../../common/zoned-time';
import { atLeast } from '../ai-access';
import { clip, when } from '../tools/tool-context';
import { defineAction, type ActionContext } from './action';
import {
  clockInput,
  dayInput,
  localWindow,
  managedShift,
  position,
  requireLocation,
  rosterPerson,
} from './resolve';

/** Managers of the conversation's location (admins count). */
export const managesHere = (ctx: ActionContext) =>
  !!ctx.orgId && !!ctx.locationId && atLeast(ctx.accessRole, 'manager');

const shiftIdInput = z
  .uuid()
  .describe('shiftId from get_location_schedule or get_coverage_gaps');

/** "Sat, Jan 2" from YYYY-MM-DD. */
const sayDay = (day: string) =>
  new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(new Date(`${day}T12:00:00Z`));

const label = (startsAt: Date, endsAt: Date, tz: string) => {
  const w = when(startsAt, endsAt, tz);
  return `${w.day}, ${w.time}`;
};

/** Re-check on confirm: the change runs for the conversation's location only. */
function sameLocation(ctx: ActionContext, locationId: string) {
  const here = requireLocation(ctx);
  if (here.locationId !== locationId) {
    throw new BadRequestException('This change is for another location');
  }
  return here;
}

/** Most shifts one proposal may create (two weeks of days). */
const MAX_SHIFTS_AT_ONCE = 14;

export const scheduleActions = [
  defineAction({
    name: 'create_shift',
    description:
      'draft shift(s) here, assigned or open; several days at once with dates',
    usage: 'date or dates: [days], start, end, person?, position?, notes?',
    available: managesHere,
    input: z
      .object({
        date: dayInput.optional(),
        dates: z
          .array(dayInput)
          .min(1)
          .max(MAX_SHIFTS_AT_ONCE)
          .optional()
          .describe(
            'Several days with the same times (e.g. Mon–Fri next week): one shift each',
          ),
        start: clockInput,
        end: clockInput.describe(
          'End time, HH:MM; at or before the start means the next day',
        ),
        person: z
          .string()
          .max(100)
          .optional()
          .describe('Who works it, by name. Leave out for an open shift.'),
        position: z
          .string()
          .max(60)
          .optional()
          .describe('Job position by name (RN, CNA…), not an access role'),
        notes: z
          .string()
          .max(500)
          .optional()
          .describe('Only a note the person gave; never make one up'),
      })
      .refine((i) => !!i.date !== !!i.dates, {
        message: 'Give either date or dates',
      }),
    args: z.object({
      locationId: z.string(),
      userId: z.string().nullable(),
      positionId: z.string().nullable(),
      windows: z
        .array(
          z.object({ startsAt: z.iso.datetime(), endsAt: z.iso.datetime() }),
        )
        .min(1)
        .max(MAX_SHIFTS_AT_ONCE),
      notes: z.string().max(500).nullable(),
    }),
    async prepare(deps, ctx, input) {
      const { orgId, locationId } = requireLocation(ctx);
      await deps.access.assertCanManageLocation(orgId, locationId, ctx.userId);
      const days = [...new Set(input.dates ?? [input.date!])].sort();
      const windows = days.map((day) =>
        localWindow(day, input.start, input.end, ctx.timezone),
      );
      const person = input.person
        ? await rosterPerson(deps, orgId, locationId, input.person)
        : null;
      const pos = input.position
        ? await position(deps, orgId, input.position)
        : null;
      if (person && pos && !person.positions.some((p) => p.id === pos.id)) {
        throw new BadRequestException(
          `${person.name} isn't set up as ${pos.name}. An admin can add the position to them first.`,
        );
      }
      const who = `${pos ? ` for ${pos.name}` : ''}, ${person ? `assigned to ${person.name}` : 'left open (unassigned)'}${input.notes ? `, with the note "${clip(input.notes)}"` : ''}`;
      const first = windows[0];
      const summary =
        windows.length === 1
          ? `Create a draft shift on ${label(first.startsAt, first.endsAt, ctx.timezone)}${who}. Staff won't see it until the schedule is published.`
          : `Create ${windows.length} draft shifts, ${when(first.startsAt, first.endsAt, ctx.timezone).time} on ${windows
              .map((w) => when(w.startsAt, w.endsAt, ctx.timezone).day)
              .join(
                '; ',
              )}${who}. Staff won't see them until the schedule is published.`;
      return {
        args: {
          locationId,
          userId: person?.userId ?? null,
          positionId: pos?.id ?? null,
          windows: windows.map((w) => ({
            startsAt: w.startsAt.toISOString(),
            endsAt: w.endsAt.toISOString(),
          })),
          notes: input.notes?.trim() || null,
        },
        summary,
      };
    },
    async execute(deps, ctx, args) {
      const { orgId } = sameLocation(ctx, args.locationId);
      await deps.access.assertCanManageLocation(
        orgId,
        args.locationId,
        ctx.userId,
      );
      const created: Awaited<ReturnType<typeof deps.shifts.create>>[] = [];
      const failed: string[] = [];
      let firstError: unknown = null;
      // One at a time, each with the service's own checks (overlaps and
      // positions). A day that's refused is reported; the rest still happen.
      for (const w of args.windows) {
        try {
          created.push(
            await deps.shifts.create(orgId, ctx.userId, {
              locationId: args.locationId,
              userId: args.userId ?? undefined,
              positionId: args.positionId ?? undefined,
              startsAt: w.startsAt,
              endsAt: w.endsAt,
              notes: args.notes ?? undefined,
            }),
          );
        } catch (e) {
          if (!(e instanceof HttpException) || e.getStatus() >= 500) throw e;
          firstError ??= e;
          const day = when(
            new Date(w.startsAt),
            new Date(w.endsAt),
            ctx.timezone,
          ).day;
          failed.push(`${day} (${e.message})`);
        }
      }
      if (!created.length) throw firstError as Error;
      const one = created[0];
      const whoFor = one.user
        ? `for ${one.user.firstName} ${one.user.lastName}`.trim()
        : 'left open';
      const made =
        created.length === 1
          ? `I created a draft shift on ${label(one.startsAt, one.endsAt, ctx.timezone)}, ${whoFor}`
          : `I created ${created.length} draft shifts (${created
              .map((c) => when(c.startsAt, c.endsAt, ctx.timezone).day)
              .join('; ')}), ${whoFor}`;
      const skipped = failed.length
        ? ` I couldn't create ${failed.join('; ')}.`
        : '';
      return {
        result: {
          shiftId: one.id,
          shiftIds: created.map((c) => c.id),
          failed: failed.length,
        },
        message: `Done: ${made}.${skipped}`,
      };
    },
    // Offer to publish what was just drafted, so they needn't ask.
    followUp(ctx, args, done) {
      const n = Array.isArray(done.result.shiftIds)
        ? done.result.shiftIds.length
        : 1;
      const them = n === 1 ? 'it' : 'them';
      const days = args.windows.map((w) =>
        dateKeyIn(new Date(w.startsAt), ctx.timezone),
      );
      return {
        change: 'publish_schedule',
        input: { from: days[0], to: days[days.length - 1] },
        ask: `Want me to publish ${them} now so staff can see ${them}?`,
        otherwise: `Publish the schedule when you're ready for staff to see ${them}.`,
      };
    },
  }),

  defineAction({
    name: 'update_shift',
    description:
      "change a shift's day, times, position ('none' clears) or notes",
    usage: 'shiftId, date?, start?, end?, position?, notes?',
    available: managesHere,
    input: z.object({
      shiftId: shiftIdInput,
      date: dayInput.optional().describe('New day; default: unchanged'),
      start: clockInput.optional(),
      end: clockInput.optional(),
      position: z
        .string()
        .max(60)
        .optional()
        .describe('New position by name, or "none" to clear it'),
      notes: z
        .string()
        .max(500)
        .optional()
        .describe('New notes, or an empty string to clear them'),
    }),
    args: z.object({
      shiftId: z.string(),
      locationId: z.string(),
      startsAt: z.iso.datetime().optional(),
      endsAt: z.iso.datetime().optional(),
      positionId: z.string().nullable().optional(),
      notes: z.string().max(500).nullable().optional(),
    }),
    async prepare(deps, ctx, input) {
      const shift = await managedShift(deps, ctx, input.shiftId);
      if (shift.status === 'cancelled') {
        throw new BadRequestException("A cancelled shift can't be edited");
      }
      const changes: string[] = [];
      let times: { startsAt: Date; endsAt: Date } | null = null;
      if (input.date || input.start || input.end) {
        const local = when(shift.startsAt, shift.endsAt, shift.tz);
        const clock = (d: Date) =>
          new Intl.DateTimeFormat('en-GB', {
            timeZone: shift.tz,
            hour: '2-digit',
            minute: '2-digit',
            hourCycle: 'h23',
          }).format(d);
        times = localWindow(
          input.date ?? local.date,
          input.start ?? clock(shift.startsAt),
          input.end ?? clock(shift.endsAt),
          shift.tz,
        );
        changes.push(
          `move it to ${label(times.startsAt, times.endsAt, shift.tz)}`,
        );
      }
      let positionId: string | null | undefined;
      if (input.position !== undefined) {
        if (input.position.trim().toLowerCase() === 'none') {
          positionId = null;
          changes.push('clear its position');
        } else {
          const pos = await position(deps, shift.orgId, input.position);
          positionId = pos.id;
          changes.push(`make it a ${pos.name} shift`);
        }
      }
      if (input.notes !== undefined) {
        changes.push(
          input.notes.trim() ? 'update its notes' : 'clear its notes',
        );
      }
      if (!changes.length) {
        throw new BadRequestException('Say what to change about the shift');
      }
      return {
        args: {
          shiftId: shift.id,
          locationId: shift.locationId,
          ...(times
            ? {
                startsAt: times.startsAt.toISOString(),
                endsAt: times.endsAt.toISOString(),
              }
            : {}),
          ...(positionId !== undefined ? { positionId } : {}),
          ...(input.notes !== undefined
            ? { notes: input.notes.trim() || null }
            : {}),
        },
        summary: `Change the shift on ${shift.label}${shift.assignee ? ` (${shift.assignee})` : ' (open)'}: ${changes.join(', ')}.${shift.status === 'published' ? ' It stays published, and the assignee is told.' : ''}`,
      };
    },
    async execute(deps, ctx, args) {
      const { orgId } = sameLocation(ctx, args.locationId);
      const updated = await deps.shifts.update(
        orgId,
        ctx.userId,
        args.shiftId,
        {
          ...(args.startsAt
            ? { startsAt: args.startsAt, endsAt: args.endsAt }
            : {}),
          ...(args.positionId !== undefined
            ? { positionId: args.positionId }
            : {}),
          ...(args.notes !== undefined ? { notes: args.notes } : {}),
        },
      );
      return {
        result: { shiftId: updated.id },
        message: `Done: the shift is now ${label(updated.startsAt, updated.endsAt, ctx.timezone)}${updated.position ? ` (${updated.position.name})` : ''}.`,
      };
    },
  }),

  defineAction({
    name: 'assign_shift',
    description: "give a shift to someone on this location's team",
    usage: 'shiftId, person',
    available: managesHere,
    input: z.object({
      shiftId: shiftIdInput,
      person: z.string().max(100).describe('Who should work it, by name'),
    }),
    args: z.object({
      shiftId: z.string(),
      locationId: z.string(),
      userId: z.string(),
    }),
    async prepare(deps, ctx, input) {
      const shift = await managedShift(deps, ctx, input.shiftId);
      if (shift.status === 'cancelled') {
        throw new BadRequestException("A cancelled shift can't be assigned");
      }
      const person = await rosterPerson(
        deps,
        shift.orgId,
        shift.locationId,
        input.person,
      );
      if (shift.userId === person.userId) {
        throw new BadRequestException(`${person.name} already has this shift`);
      }
      return {
        args: {
          shiftId: shift.id,
          locationId: shift.locationId,
          userId: person.userId,
        },
        summary: `Assign the ${shift.position ? `${shift.position.name} ` : ''}shift on ${shift.label} to ${person.name}${shift.assignee ? `, taking it off ${shift.assignee}` : ''}.`,
      };
    },
    async execute(deps, ctx, args) {
      const { orgId } = sameLocation(ctx, args.locationId);
      const updated = await deps.shifts.update(
        orgId,
        ctx.userId,
        args.shiftId,
        {
          userId: args.userId,
        },
      );
      const who = updated.user
        ? `${updated.user.firstName} ${updated.user.lastName}`.trim()
        : 'them';
      return {
        result: { shiftId: updated.id, userId: args.userId },
        message: `Done: ${who} now has the shift on ${label(updated.startsAt, updated.endsAt, ctx.timezone)}.${updated.responseStatus === 'pending' ? ' It’s outside their availability, so they’ll be asked to accept it.' : ''}`,
      };
    },
  }),

  defineAction({
    name: 'unassign_shift',
    description: 'take the assignee off a shift, leaving it open',
    usage: 'shiftId',
    available: managesHere,
    input: z.object({ shiftId: shiftIdInput }),
    args: z.object({ shiftId: z.string(), locationId: z.string() }),
    async prepare(deps, ctx, input) {
      const shift = await managedShift(deps, ctx, input.shiftId);
      if (!shift.userId) {
        throw new BadRequestException('That shift is already open');
      }
      return {
        args: { shiftId: shift.id, locationId: shift.locationId },
        summary: `Take ${shift.assignee} off the shift on ${shift.label}, leaving it open.${shift.status === 'published' ? ` ${shift.assignee} will be told.` : ''}`,
      };
    },
    async execute(deps, ctx, args) {
      const { orgId } = sameLocation(ctx, args.locationId);
      const updated = await deps.shifts.update(
        orgId,
        ctx.userId,
        args.shiftId,
        {
          userId: null,
        },
      );
      return {
        result: { shiftId: updated.id },
        message: `Done: the shift on ${label(updated.startsAt, updated.endsAt, ctx.timezone)} is open now.`,
      };
    },
  }),

  defineAction({
    name: 'cancel_shift',
    description: 'cancel a published shift (assignee is told)',
    usage: 'shiftId',
    available: managesHere,
    input: z.object({ shiftId: shiftIdInput }),
    args: z.object({ shiftId: z.string(), locationId: z.string() }),
    async prepare(deps, ctx, input) {
      const shift = await managedShift(deps, ctx, input.shiftId);
      if (shift.status !== 'published') {
        throw new BadRequestException(
          shift.status === 'draft'
            ? 'That shift is a draft: it can be deleted instead'
            : 'That shift is already cancelled',
        );
      }
      return {
        args: { shiftId: shift.id, locationId: shift.locationId },
        summary: `Cancel the published shift on ${shift.label}${shift.assignee ? ` (${shift.assignee}, who will be told)` : ' (open)'}.`,
      };
    },
    async execute(deps, ctx, args) {
      const { orgId } = sameLocation(ctx, args.locationId);
      const cancelled = await deps.shifts.cancel(
        orgId,
        ctx.userId,
        args.shiftId,
      );
      return {
        result: { shiftId: cancelled.id },
        message: `Done: the shift on ${label(cancelled.startsAt, cancelled.endsAt, ctx.timezone)} is cancelled.`,
      };
    },
  }),

  defineAction({
    name: 'delete_shift',
    description: 'delete a draft shift',
    usage: 'shiftId',
    available: managesHere,
    input: z.object({ shiftId: shiftIdInput }),
    args: z.object({ shiftId: z.string(), locationId: z.string() }),
    async prepare(deps, ctx, input) {
      const shift = await managedShift(deps, ctx, input.shiftId);
      if (shift.status !== 'draft') {
        throw new BadRequestException(
          'Only draft shifts can be deleted here: cancel a published shift instead',
        );
      }
      return {
        args: { shiftId: shift.id, locationId: shift.locationId },
        summary: `Delete the draft shift on ${shift.label}${shift.assignee ? ` (${shift.assignee})` : ' (open)'}.`,
      };
    },
    async execute(deps, ctx, args) {
      const { orgId } = sameLocation(ctx, args.locationId);
      // Still a draft? It may have been published since it was proposed.
      const shift = await managedShift(deps, ctx, args.shiftId);
      if (shift.status !== 'draft') {
        throw new BadRequestException(
          'That shift was published meanwhile, so it wasn’t deleted. Cancel it instead.',
        );
      }
      await deps.shifts.remove(orgId, ctx.userId, args.shiftId);
      return {
        result: { shiftId: args.shiftId },
        message: `Done: the draft shift on ${shift.label} is deleted.`,
      };
    },
  }),

  defineAction({
    name: 'publish_schedule',
    description: "publish this location's drafts between two days",
    usage: 'from, to',
    available: managesHere,
    input: z.object({
      from: dayInput.describe('First day, YYYY-MM-DD'),
      to: dayInput.describe('Last day (inclusive), YYYY-MM-DD'),
    }),
    args: z.object({
      locationId: z.string(),
      from: z.iso.datetime(),
      to: z.iso.datetime(),
    }),
    async prepare(deps, ctx, input) {
      const { orgId, locationId } = requireLocation(ctx);
      await deps.access.assertCanManageLocation(orgId, locationId, ctx.userId);
      if (input.to < input.from) {
        throw new BadRequestException(
          'The last day must be on or after the first',
        );
      }
      if (addDays(input.from, 62) < input.to) {
        throw new BadRequestException('Publish at most two months at a time');
      }
      const from = zonedToUtc(input.from, 0, ctx.timezone);
      const to = zonedToUtc(addDays(input.to, 1), 0, ctx.timezone);
      const shifts = await deps.shifts.list(
        orgId,
        ctx.userId,
        { from, to },
        locationId,
      );
      const drafts = shifts.filter(
        (s) => s.status === 'draft' && s.startsAt >= from && s.startsAt < to,
      );
      if (!drafts.length) {
        throw new BadRequestException(
          `There are no draft shifts to publish from ${sayDay(input.from)} to ${sayDay(input.to)}`,
        );
      }
      const open = drafts.filter((s) => !s.userId).length;
      return {
        args: { locationId, from: from.toISOString(), to: to.toISOString() },
        summary: `Publish ${drafts.length} draft shift${drafts.length === 1 ? '' : 's'} from ${sayDay(input.from)} to ${sayDay(input.to)}${open ? ` (${open} still open)` : ''}. Everyone on them is told.`,
      };
    },
    async execute(deps, ctx, args) {
      const { orgId } = sameLocation(ctx, args.locationId);
      await deps.access.assertCanManageLocation(
        orgId,
        args.locationId,
        ctx.userId,
      );
      const { published } = await deps.shifts.publish(
        orgId,
        args.locationId,
        new Date(args.from),
        new Date(args.to),
      );
      return {
        result: { published },
        message: published
          ? `Done: I published ${published} shift${published === 1 ? '' : 's'}, and everyone on them has been told.`
          : 'There was nothing left to publish: those drafts were already published.',
      };
    },
  }),
];
