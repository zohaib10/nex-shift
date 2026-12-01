import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AddLocationDto } from './dto/add-location.dto';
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
      data: {
        orgId,
        name: dto.name,
        address: dto.address,
        city: dto.city,
        state: dto.state.toUpperCase(),
        zip: dto.zip,
        timezone: resolveTimezone(dto).timezone,
      },
      select: { id: true, name: true, timezone: true },
    });
  }
}
