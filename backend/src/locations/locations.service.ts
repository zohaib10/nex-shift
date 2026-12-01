import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AddLocationDto } from './dto/add-location.dto';
import { UpdateLocationDto } from './dto/update-location.dto';
import { SetLocationHoursDto } from './dto/set-location-hours.dto';
import { assertValidWeek } from '../common/weekly-windows';
import { LOCATION_FIELDS } from './location-fields';
import { resolveTimezone } from './timezones';

@Injectable()
export class LocationsService {
  constructor(private prisma: PrismaService) {}

  /** For the forms' "Time zone detected" hint. Same rules as saving a location. */
  getTimezone(state: string, city?: string, zip?: string) {
    return resolveTimezone({ state, city, zip });
  }

  async addLocation(orgId: string, dto: AddLocationDto) {
    const org = await this.prisma.organization.findUnique({
      where: { id: orgId },
    });
    if (!org) throw new NotFoundException('Organization not found');

    return this.prisma.location.create({
      data: { orgId, ...this.addressFields(dto) },
      select: LOCATION_FIELDS,
    });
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
    const location = await this.prisma.location.findFirst({
      where: { id: locationId, orgId },
      select: { id: true },
    });
    if (!location) throw new NotFoundException('Location not found');

    return this.prisma.location.update({
      where: { id: locationId },
      data: this.addressFields(dto),
      select: LOCATION_FIELDS,
    });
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
