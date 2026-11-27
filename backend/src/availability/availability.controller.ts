import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import type { User } from '@prisma/client';
import { CurrentUser } from '../auth/auth.decorators';
import { parseDateKeys } from '../common/parse-date-keys';
import { OrgAccessService } from '../organizations/org-access.service';
import { AvailabilityService } from './availability.service';
import { AddUnavailableDateDto } from './dto/add-unavailable-date.dto';
import { SetWeeklyAvailabilityDto } from './dto/set-weekly-availability.dto';

/**
 * Your own availability lives at /availability: it belongs to the person,
 * across every organization. Managers read it per location.
 */
@Controller()
export class AvailabilityController {
  constructor(
    private availability: AvailabilityService,
    private access: OrgAccessService,
  ) {}

  @Get('availability')
  mine(@CurrentUser() user: User) {
    return this.availability.getMine(user.id);
  }

  @Put('availability/weekly')
  setWeekly(@CurrentUser() user: User, @Body() dto: SetWeeklyAvailabilityDto) {
    return this.availability.setWeekly(user.id, dto);
  }

  @Post('availability/dates')
  addDate(@CurrentUser() user: User, @Body() dto: AddUnavailableDateDto) {
    return this.availability.addDate(user.id, dto);
  }

  @Delete('availability/dates/:id')
  removeDate(@CurrentUser() user: User, @Param('id') id: string) {
    return this.availability.removeDate(user.id, id);
  }

  @Get('organizations/:orgId/locations/:locationId/availability')
  async forLocation(
    @CurrentUser() user: User,
    @Param('orgId') orgId: string,
    @Param('locationId') locationId: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    await this.access.assertCanManageLocation(orgId, locationId, user.id);
    const range = parseDateKeys(from, to);
    return this.availability.forLocation(
      orgId,
      locationId,
      range.from,
      range.to,
    );
  }
}
