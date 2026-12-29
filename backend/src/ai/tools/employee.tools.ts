import type { ToolSet } from 'ai';
import { z } from 'zod';
import { atLeast } from '../ai-access';
import type { AiToolDeps } from './tool-deps';
import { aiTool, capped, personName, type AiToolContext } from './tool-context';

const nameFilter = z
  .string()
  .max(100)
  .optional()
  .describe('Part of a person’s name, to look up one person');

const matches = (name: string, filter?: string) =>
  !filter || name.toLowerCase().includes(filter.trim().toLowerCase());

/** The team: who works at the location (managers) or in the organization (admins). */
export function employeeTools(deps: AiToolDeps, ctx: AiToolContext): ToolSet {
  const tools: ToolSet = {};

  if (ctx.locationId && atLeast(ctx.accessRole, 'manager')) {
    const locationId = ctx.locationId;
    tools.list_location_team = aiTool(ctx, 'list_location_team', {
      description:
        'Managers: people who can be scheduled here, with access role and job positions.',
      inputSchema: z.object({ name: nameFilter }),
      execute: async ({ name }) => {
        await deps.access.assertCanManageLocation(
          ctx.orgId,
          locationId,
          ctx.userId,
        );
        const roster = await deps.shifts.roster(ctx.orgId, locationId);
        const rows = roster
          .map((p) => ({
            name: personName(p) ?? '',
            role: p.role,
            positions: p.positions.map((x) => x.name),
          }))
          .filter((p) => matches(p.name, name));
        return capped(rows);
      },
    });
  }

  if (atLeast(ctx.accessRole, 'admin')) {
    tools.list_org_members = aiTool(ctx, 'list_org_members', {
      description:
        'Admins: everyone in the organization, with roles, locations and job positions.',
      inputSchema: z.object({ name: nameFilter }),
      execute: async ({ name }) => {
        await deps.access.assertOrgAdmin(ctx.orgId, ctx.userId);
        const members = await deps.members.listMembers(ctx.orgId);
        const rows = members
          .map((m) => ({
            name: personName(m) ?? '',
            orgRole: m.role,
            locations: m.locations.map((l) => `${l.name} (${l.role})`),
            positions: m.positions.map((p) => p.name),
          }))
          .filter((m) => matches(m.name, name));
        return capped(rows);
      },
    });
  }

  return tools;
}
