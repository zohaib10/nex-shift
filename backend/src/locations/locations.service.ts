import { randomUUID } from 'crypto';
import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AddLocationDto } from './dto/add-location.dto';
import { UpdateLocationDto } from './dto/update-location.dto';
import { SetLocationHoursDto } from './dto/set-location-hours.dto';
import { assertValidWeek } from '../common/weekly-windows';
import { LOCATION_FIELDS } from './location-fields';
import { resolveTimezone } from './timezones';
import { TransactionsService } from '../transactions/transactions.service';
import { changedFields } from '../transactions/transaction-event';

/** What a location event records: the clinic's name and where it is (business data, not personal). */
const locationState = (l: {
  name: string;
  address: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  timezone: string | null;
}) => ({
  name: l.name,
  address: l.address,
  city: l.city,
  state: l.state,
  zip: l.zip,
  timezone: l.timezone,
});

@Injectable()
export class LocationsService {
  constructor(
    private prisma: PrismaService,
    private events: TransactionsService,
  ) {}

  /** For the forms' "Time zone detected" hint. Same rules as saving a location. */
  getTimezone(state: string, city?: string, zip?: string) {
    return resolveTimezone({ state, city, zip });
  }

  async addLocation(orgId: string, dto: AddLocationDto) {
    const org = await this.prisma.organization.findUnique({
      where: { id: orgId },
    });
    if (!org) throw new NotFoundException('Organization not found');

    const id = randomUUID();
    const fields = this.addressFields(dto);
    const [created] = await this.prisma.$transaction([
      this.prisma.location.create({
        data: { id, orgId, ...fields },
        select: LOCATION_FIELDS,
      }),
      this.events.outbox({
        action: 'LOCATION_CREATED',
        organizationId: orgId,
        locationId: id,
        entityType: 'LOCATION',
        entityId: id,
        newState: locationState(fields),
      }),
    ]);
    return created;
  }

  /**
   * Rename a location or fix its address. The timezone follows the new
   * address. Existing shifts keep their instants, so a shift saved as 9 AM
   * under the old timezone shows at the matching time in the new one.
   */
  async updateLocation(
    orgId: string,
    locationId: string,
    dto: UpdateLocationDto,
  ) {
    // Same query as before, with the fields the event compares (no hours: that'd be a second query).
    const location = await this.prisma.location.findFirst({
      where: { id: locationId, orgId },
      select: {
        name: true,
        address: true,
        city: true,
        state: true,
        zip: true,
        timezone: true,
      },
    });
    if (!location) throw new NotFoundException('Location not found');

    const fields = this.addressFields(dto);
    const previousState = locationState(location);
    const newState = locationState(fields);
    const [updated] = await this.prisma.$transaction([
      this.prisma.location.update({
        where: { id: locationId },
        data: fields,
        select: LOCATION_FIELDS,
      }),
      this.events.outbox({
        action: 'LOCATION_UPDATED',
        organizationId: orgId,
        locationId,
        entityType: 'LOCATION',
        entityId: locationId,
        previousState,
        newState,
        metadata: { changedFields: changedFields(previousState, newState) },
      }),
    ]);
    return updated;
  }

  /**
   * Replace the location's weekly opening hours. They're what coverage gaps
   * are measured against: open time with nobody on a published shift.
   */
  async setHours(orgId: string, locationId: string, dto: SetLocationHoursDto) {
    assertValidWeek(dto.windows);
    const location = await this.prisma.location.findFirst({
      where: { id: locationId, orgId },
      select: { id: true },
    });
    if (!location) throw new NotFoundException('Location not found');

    await this.prisma.$transaction([
      this.prisma.locationHours.deleteMany({ where: { locationId } }),
      this.prisma.locationHours.createMany({
        data: dto.windows.map((w) => ({ locationId, ...w })),
      }),
      this.events.outbox({
        action: 'LOCATION_HOURS_UPDATED',
        organizationId: orgId,
        locationId,
        entityType: 'LOCATION',
        entityId: locationId,
        newState: {
          windows: dto.windows.map((w) => ({ ...w })),
        },
        metadata: { windowCount: dto.windows.length },
      }),
    ]);
    return this.prisma.location.findUniqueOrThrow({
      where: { id: locationId },
      select: LOCATION_FIELDS,
    });
  }

  private addressFields(dto: AddLocationDto) {
    return {
      name: dto.name,
      address: dto.address,
      city: dto.city,
      state: dto.state.toUpperCase(),
      zip: dto.zip,
      timezone: resolveTimezone(dto).timezone,
    };
  }
}
