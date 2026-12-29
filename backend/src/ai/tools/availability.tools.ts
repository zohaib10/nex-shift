import type { ToolSet } from 'ai';
import { z } from 'zod';
import { atLeast } from '../ai-access';
import type { AiToolDeps } from './tool-deps';
import {
  aiTool,
  capped,
  clip,
  dayRange,
  dayRangeInput,
  personName,
  weeklyHours,
  type AiToolContext,
} from './tool-context';

const NOT_SET =
  'Not set: treated as available any time until they save their hours.';

export function availabilityTools(
  deps: AiToolDeps,
  ctx: AiToolContext,
): ToolSet {
  const tools: ToolSet = {
    get_my_availability: aiTool(ctx, 'get_my_availability', {
      description: "The person's weekly availability and upcoming days off.",
      inputSchema: z.object({}),
      execute: async () => {
        const mine = await deps.availability.getMine(ctx.userId);
        return {
          weekly: mine.isSet ? weeklyHours(mine.windows) : NOT_SET,
          daysOff: capped(
            mine.unavailableDates.map((d) => ({
              date: d.date,
              ...(d.note ? { note: clip(d.note) } : {}),
            })),
          ),
        };
      },
    }),
  };

  if (ctx.locationId && atLeast(ctx.accessRole, 'manager')) {
    const locationId = ctx.locationId;
    tools.get_team_availability = aiTool(ctx, 'get_team_availability', {
      description:
        "Managers: each person's weekly availability and days off between two days.",
      inputSchema: z.object({
        ...dayRangeInput,
        name: z
          .string()
          .max(100)
          .optional()
          .describe('Part of a person’s name, to look up one person'),
      }),
      execute: async (input) => {
        await deps.access.assertCanManageLocation(
          ctx.orgId,
          locationId,
          ctx.userId,
        );
        const range = dayRange(input, ctx.timezone);
        const [people, roster] = await Promise.all([
          deps.availability.forLocation(
            ctx.orgId,
            locationId,
            range.from,
            range.to,
          ),
          deps.shifts.roster(ctx.orgId, locationId),
        ]);
        // The roster leaves out deleted accounts; so does this.
        const names = new Map(roster.map((p) => [p.userId, personName(p)]));
        const filter = input.name?.trim().toLowerCase();
        const rows = people
          .filter((p) => names.has(p.userId))
          .map((p) => ({
            name: names.get(p.userId)!,
            weekly: p.isSet ? weeklyHours(p.windows) : NOT_SET,
            // Dates only: day-off notes are free text, left out to keep the
            // answer short and other people's notes out of the model.
            daysOff: p.unavailableDates.map((d) => d.date),
          }))
          .filter((p) => !filter || p.name.toLowerCase().includes(filter));
        return { from: range.from, to: range.to, ...capped(rows) };
      },
    });
  }

  return tools;
}
