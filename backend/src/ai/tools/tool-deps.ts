import type { PrismaService } from '../../prisma/prisma.service';
import type { OrgAccessService } from '../../organizations/org-access.service';
import type { OrganizationsService } from '../../organizations/organizations.service';
import type { ShiftsService } from '../../shifts/shifts.service';
import type { ShiftRequestsService } from '../../shifts/shift-requests.service';
import type { AvailabilityService } from '../../availability/availability.service';
import type { MembersService } from '../../members/members.service';
import type { PositionsService } from '../../positions/positions.service';
import type { LocationsService } from '../../locations/locations.service';
import type { InvitesService } from '../../invites/invites.service';
import type { AnalyticsService } from '../../analytics/analytics.service';

/** The existing services tools call: they hold the business and access rules. */
export interface AiToolDeps {
  prisma: PrismaService;
  access: OrgAccessService;
  organizations: OrganizationsService;
  shifts: ShiftsService;
  requests: ShiftRequestsService;
  availability: AvailabilityService;
  members: MembersService;
  positions: PositionsService;
  locations: LocationsService;
  invites: InvitesService;
  analytics: AnalyticsService;
}

/**
 * Names and timezones of the organization's locations, for labelling rows
 * the services return (shifts and requests carry only a location id).
 */
export async function locationLabels(
  deps: AiToolDeps,
  orgId: string,
  ids: string[],
) {
  const rows = await deps.prisma.location.findMany({
    where: { orgId, id: { in: [...new Set(ids)] } },
    select: { id: true, name: true, timezone: true },
  });
  const byId = new Map(rows.map((l) => [l.id, l]));
  return (id: string) => {
    const l = byId.get(id);
    return {
      name: l?.name ?? 'Unknown location',
      timezone: l?.timezone || 'UTC',
    };
  };
}
