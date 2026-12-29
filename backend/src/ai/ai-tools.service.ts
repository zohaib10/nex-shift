import { Injectable } from '@nestjs/common';
import type { ToolSet } from 'ai';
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
import {
  changeTool,
  type ActionContext,
  type ProposalBox,
} from './actions/action';
import { ACTIONS } from './actions';
import { availabilityTools } from './tools/availability.tools';
import { employeeTools } from './tools/employee.tools';
import { insightTools } from './tools/insight.tools';
import { requestTools } from './tools/request.tools';
import { scheduleTools } from './tools/schedule.tools';
import type { AiToolDeps } from './tools/tool-deps';
import { toolContext, type AiToolContext } from './tools/tool-context';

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
    };
  }

  /** Everything this chat may use: read tools in an organization, plus the changes it may propose. */
  forChat(context: ActionContext, box: ProposalBox): ToolSet {
    const ctx: ActionContext = Object.freeze({ ...context });
    const read =
      ctx.orgId && ctx.orgRole
        ? this.forContext({ ...ctx, orgId: ctx.orgId, orgRole: ctx.orgRole })
        : {};
    const offered = ACTIONS.filter((a) => a.available(ctx));
    return {
      ...read,
      ...(offered.length
        ? { propose_change: changeTool(this.deps, ctx, offered, box) }
        : {}),
    };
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
    };
  }
}
