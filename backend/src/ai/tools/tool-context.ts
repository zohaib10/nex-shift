import { BadRequestException, HttpException, Logger } from '@nestjs/common';
import type { Tool } from 'ai';
import { z } from 'zod';
import type { OrgRole } from '../../organizations/roles';
import { addDays, dateKeyIn, describeShiftTime } from '../../common/zoned-time';
import type { AiAccessRole } from '../ai-access';

/**
 * Who a chat's tools act for, built by the server from the verified
 * conversation: the signed-in user and the organization and location access
 * was just checked for. Tools read these from the closure; none takes a user,
 * organization or location id as input, so the model can't act as someone
 * else or reach outside the conversation's scope. The services they call
 * check access again, the same way they do for the REST endpoints.
 */
export interface AiToolContext {
  readonly userId: string;
  readonly orgId: string;
  readonly locationId: string | null;
  readonly orgRole: OrgRole;
  readonly accessRole: AiAccessRole;
  /** The location's timezone, or UTC without one (org-wide conversations). */
  readonly timezone: string;
}

export function toolContext(ctx: AiToolContext): AiToolContext {
  return Object.freeze({ ...ctx });
}

/** Most rows a list tool returns; the rest are counted, not sent. */
export const MAX_TOOL_ROWS = 50;

/** Longest free text (notes, reasons) passed to the model. */
const MAX_TEXT = 200;

const logger = new Logger('AiTools');

export type ToolOutput = Record<string, unknown>;

/**
 * One tool: a Zod-validated input and an execute function that runs with the
 * trusted context. Failures come back to the model as `{ error }` so it can
 * tell the person: our own HttpExceptions keep their message (they're written
 * for users: "Location not found"); anything else becomes a generic message
 * and is logged by name only.
 */
export function aiTool<SCHEMA extends z.ZodType<Record<string, unknown>>>(
  ctx: { readonly userId: string; readonly orgId: string | null },
  name: string,
  def: {
    description: string;
    inputSchema: SCHEMA;
    execute: (input: z.infer<SCHEMA>) => Promise<ToolOutput>;
  },
): Tool {
  // A plain Tool object: the SDK's tool() only returns its argument, and
  // importing it at runtime would tie this file to the ESM-only SDK.
  const t: Tool<z.infer<SCHEMA>, ToolOutput> = {
    description: def.description,
    inputSchema: def.inputSchema,
    execute: async (input: z.infer<SCHEMA>) => {
      try {
        return await def.execute(input);
      } catch (e) {
        if (e instanceof HttpException && e.getStatus() < 500) {
          logger.warn(
            `ai: tool refused name=${name} status=${e.getStatus()} org=${ctx.orgId ?? '-'} by=${ctx.userId}`,
          );
          return { error: e.message };
        }
        logger.error(
          `ai: tool failed name=${name} org=${ctx.orgId ?? '-'} by=${ctx.userId}: ${(e as Error)?.name ?? 'Error'}`,
        );
        return { error: 'That information couldn’t be loaded right now.' };
      }
    },
  };
  return t;
}

/** The first MAX_TOOL_ROWS rows, and how many were left out. */
export function capped<T>(rows: T[]) {
  return {
    items: rows.slice(0, MAX_TOOL_ROWS),
    ...(rows.length > MAX_TOOL_ROWS
      ? { omitted: rows.length - MAX_TOOL_ROWS }
      : {}),
  };
}

export function clip(text: string | null | undefined): string | undefined {
  if (!text) return undefined;
  return text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}…` : text;
}

export const personName = (
  p: { firstName: string; lastName: string } | null | undefined,
) => (p ? `${p.firstName} ${p.lastName}`.trim() : null);

/** A shift's time as people say it, in the location's timezone. */
export function when(startsAt: Date, endsAt: Date, tz: string) {
  const { day, time } = describeShiftTime(startsAt, endsAt, tz);
  return { date: dateKeyIn(startsAt, tz), day, time };
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** "9:00 AM" from minutes after midnight (1440 = midnight at the end of the day). */
export function clock(minute: number) {
  const h = Math.floor(minute / 60) % 24;
  const m = minute % 60;
  const suffix = h < 12 ? 'AM' : 'PM';
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${suffix}`;
}

/** Weekly windows (0 = Monday) as "Mon 9:00 AM – 5:00 PM". */
export function weeklyHours(
  windows: { weekday: number; startMinute: number; endMinute: number }[],
) {
  return windows.map(
    (w) =>
      `${WEEKDAYS[w.weekday] ?? '?'} ${clock(w.startMinute)} – ${clock(w.endMinute)}`,
  );
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Most days a date-range tool covers. */
export const MAX_RANGE_DAYS = 31;

export const dayRangeInput = {
  from: z.string().regex(DAY).optional().describe('YYYY-MM-DD; default today'),
  to: z
    .string()
    .regex(DAY)
    .optional()
    .describe(
      `YYYY-MM-DD, inclusive; default from+6; at most ${MAX_RANGE_DAYS} days`,
    ),
};

/**
 * Local days [from, to] and the UTC window that surely covers them in any
 * timezone (a day either side); callers keep rows whose local date is in
 * range.
 */
export function dayRange(
  input: { from?: string; to?: string },
  tz: string,
): { from: string; to: string; window: { from: Date; to: Date } } {
  const from = input.from ?? dateKeyIn(new Date(), tz);
  const to = input.to ?? addDays(from, 6);
  if (!isRealDay(from) || !isRealDay(to)) {
    throw new BadRequestException('Dates must be real days, as YYYY-MM-DD');
  }
  if (to < from) {
    throw new BadRequestException('The last day must be on or after the first');
  }
  if (addDays(from, MAX_RANGE_DAYS - 1) < to) {
    throw new BadRequestException(
      `Ask about at most ${MAX_RANGE_DAYS} days at a time`,
    );
  }
  return {
    from,
    to,
    window: {
      from: new Date(`${addDays(from, -1)}T00:00:00Z`),
      to: new Date(`${addDays(to, 2)}T00:00:00Z`),
    },
  };
}

function isRealDay(day: string) {
  return DAY.test(day) && addDays(day, 0) === day;
}
