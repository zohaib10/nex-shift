import { Injectable } from '@nestjs/common';
import type { Tool, ToolSet } from 'ai';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service';
import { OrgAccessService } from '../organizations/org-access.service';
import { OrganizationsService } from '../organizations/organizations.service';
import { ShiftsService } from '../shifts/shifts.service';
import { ShiftRequestsService } from '../shifts/shift-requests.service';
import { AvailabilityService } from '../availability/availability.service';
import { MembersService } from '../members/members.service';
import { PositionsService } from '../positions/positions.service';
import { LocationsService } from '../locations/locations.service';
import { InvitesService } from '../invites/invites.service';
import { AnalyticsService } from '../analytics/analytics.service';
import {
  changeTool,
  type ActionContext,
  type ProposalBox,
} from './actions/action';
import { ACTIONS } from './actions';
import { analyticsTools } from './tools/analytics.tools';
import { availabilityTools } from './tools/availability.tools';
import { employeeTools } from './tools/employee.tools';
import { insightTools } from './tools/insight.tools';
import { requestTools } from './tools/request.tools';
import { scheduleTools } from './tools/schedule.tools';
import type { AiToolDeps } from './tools/tool-deps';
import {
  aiTool,
  toolContext,
  type AiToolContext,
  type ToolOutput,
} from './tools/tool-context';
import { namedLocationContext, PROBE_LOCATION } from './tools/named-location';
import { atLeast } from './ai-access';

/**
 * The assistant's tools for one chat, built for the verified context. Only
 * tools the person's access allows are offered (a staff member's model never
 * sees the team schedule tool), and each one checks access again through the
 * same services the REST endpoints use. Read tools answer directly; action
 * tools (actions/) only propose a change, which runs when the person confirms.
 */
@Injectable()
export class AiToolsService {
  readonly deps: AiToolDeps;

  constructor(
    prisma: PrismaService,
    access: OrgAccessService,
    organizations: OrganizationsService,
    shifts: ShiftsService,
    requests: ShiftRequestsService,
    availability: AvailabilityService,
    members: MembersService,
    positions: PositionsService,
    locations: LocationsService,
    invites: InvitesService,
    analytics: AnalyticsService,
  ) {
    this.deps = {
      prisma,
      access,
      organizations,
      shifts,
      requests,
      availability,
      members,
      positions,
      locations,
      invites,
      analytics,
    };
  }

  /**
   * Everything this chat may use: read tools in an organization, plus the
   * changes it may propose. In an organization-wide chat, someone who
   * manages a location also gets the location tools and changes, each taking
   * a location by name (see tools/named-location.ts), so they needn't switch
   * location in the app first.
   */
  forChat(context: ActionContext, box: ProposalBox): ToolSet {
    const ctx: ActionContext = Object.freeze({ ...context });
    const orgWide =
      !!ctx.orgId &&
      !!ctx.orgRole &&
      !ctx.locationId &&
      atLeast(ctx.accessRole, 'manager');
    const read =
      ctx.orgId && ctx.orgRole
        ? this.forContext({ ...ctx, orgId: ctx.orgId, orgRole: ctx.orgRole })
        : {};
    if (orgWide) {
      Object.assign(
        read,
        this.atNamedLocation(
          { ...ctx, orgId: ctx.orgId, orgRole: ctx.orgRole },
          read,
        ),
      );
    }
    const offered = ACTIONS.filter((a) => a.available(ctx));
    const probe = { ...ctx, locationId: PROBE_LOCATION };
    const atLocation = orgWide
      ? ACTIONS.filter((a) => !a.available(ctx) && a.available(probe))
      : [];
    return {
      ...read,
      ...(offered.length || atLocation.length
        ? {
            propose_change: changeTool(
              this.deps,
              ctx,
              offered,
              box,
              atLocation,
            ),
          }
        : {}),
    };
  }

  /**
   * The location read tools missing from an organization-wide chat, each
   * with a `location` name: resolved and access-checked per call, then the
   * same tool a chat at that location has runs.
   */
  private atNamedLocation(ctx: AiToolContext, have: ToolSet): ToolSet {
    const probe = this.forContext({
      ...ctx,
      locationId: PROBE_LOCATION,
      timezone: 'UTC',
    });
    const out: ToolSet = {};
    for (const [name, tool] of Object.entries(probe)) {
      if (have[name] || !(tool.inputSchema instanceof z.ZodObject)) continue;
      out[name] = aiTool(ctx, name, {
        description: `${typeof tool.description === 'string' ? tool.description : ''} Give the location by name.`,
        inputSchema: tool.inputSchema.extend({
          location: z.string().min(1).describe('Location name'),
        }),
        execute: async ({ location, ...rest }) => {
          const at = await namedLocationContext(
            this.deps,
            ctx,
            location as string,
          );
          const real: Tool | undefined = this.forContext(at)[name];
          if (!real?.execute) {
            return {
              error: `You can’t see that at ${at.locationName}: only its managers and admins can.`,
            };
          }
          // Our tools (aiTool) ignore the SDK's call options.
          const options = {
            toolCallId: name,
            messages: [],
          } as unknown as Parameters<NonNullable<Tool['execute']>>[1];
          return (await real.execute(rest, options)) as ToolOutput;
        },
      });
    }
    return out;
  }

  /** The read-only tools for an organization conversation. */
  forContext(context: AiToolContext): ToolSet {
    const ctx = toolContext(context);
    return {
      ...scheduleTools(this.deps, ctx),
      ...employeeTools(this.deps, ctx),
      ...availabilityTools(this.deps, ctx),
      ...requestTools(this.deps, ctx),
      ...insightTools(this.deps, ctx),
      ...analyticsTools(this.deps, ctx),
    };
  }
}
