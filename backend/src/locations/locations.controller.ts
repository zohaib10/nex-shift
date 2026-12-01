import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import type { User } from '@prisma/client';
import { CurrentUser } from '../auth/auth.decorators';
import { OrgAccessService } from '../organizations/org-access.service';
import { AddLocationDto } from './dto/add-location.dto';
import { UpdateLocationDto } from './dto/update-location.dto';
import { SetLocationHoursDto } from './dto/set-location-hours.dto';
import { LocationsService } from './locations.service';

@Controller('organizations')
export class LocationsController {
  constructor(
    private locations: LocationsService,
    private access: OrgAccessService,
  ) {}

  @Get('timezone')
  getTimezone(
    @Query('state') state: string,
    @Query('city') city?: string,
    @Query('zip') zip?: string,
  ) {
    if (!state)
      throw new BadRequestException('state query parameter is required');
    return this.locations.getTimezone(state, city, zip);
  }

  @Post(':orgId/locations')
  async addLocation(
    @CurrentUser() user: User,
    @Param('orgId') orgId: string,
    @Body() dto: AddLocationDto,
  ) {
    await this.access.assertOrgAdmin(orgId, user.id);
    return this.locations.addLocation(orgId, dto);
  }

  @Patch(':orgId/locations/:locationId')
  async updateLocation(
    @CurrentUser() user: User,
    @Param('orgId') orgId: string,
    @Param('locationId') locationId: string,
    @Body() dto: UpdateLocationDto,
  ) {
    await this.access.assertOrgAdmin(orgId, user.id);
    return this.locations.updateLocation(orgId, locationId, dto);
  }

  /** Admins anywhere, managers at their own locations. */
  @Put(':orgId/locations/:locationId/hours')
  async setHours(
    @CurrentUser() user: User,
    @Param('orgId') orgId: string,
    @Param('locationId') locationId: string,
    @Body() dto: SetLocationHoursDto,
  ) {
    await this.access.assertCanManageLocation(orgId, locationId, user.id);
    return this.locations.setHours(orgId, locationId, dto);
  }
}
