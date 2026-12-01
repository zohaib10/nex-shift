import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import type { User } from '@prisma/client';
import { CurrentUser } from '../auth/auth.decorators';
import { CreateShiftRequestDto } from './dto/create-shift-request.dto';
import { DecideShiftRequestDto } from './dto/decide-shift-request.dto';
import { RespondSwapDto } from './dto/respond-swap.dto';
import { ShiftRequestsService } from './shift-requests.service';

/**
 * Time off, time change and swap requests. Who may act depends on the
 * request (requester, coworker, or a manager of its location), so the
 * checks are in the service.
 */
@Controller('organizations')
export class ShiftRequestsController {
  constructor(private requests: ShiftRequestsService) {}

  @Get(':orgId/shift-requests')
  list(
    @CurrentUser() user: User,
    @Param('orgId') orgId: string,
    @Query('locationId') locationId?: string,
  ) {
    return this.requests.list(orgId, user.id, locationId);
  }

  @Post(':orgId/shift-requests')
  create(
    @CurrentUser() user: User,
    @Param('orgId') orgId: string,
    @Body() dto: CreateShiftRequestDto,
  ) {
    return this.requests.create(orgId, user.id, dto);
  }

  @Get(':orgId/shifts/:shiftId/swap-options')
  swapOptions(
    @CurrentUser() user: User,
    @Param('orgId') orgId: string,
    @Param('shiftId') shiftId: string,
  ) {
    return this.requests.swapOptions(orgId, user.id, shiftId);
  }

  @Post(':orgId/shift-requests/:requestId/respond')
  respond(
    @CurrentUser() user: User,
    @Param('orgId') orgId: string,
    @Param('requestId') requestId: string,
    @Body() dto: RespondSwapDto,
  ) {
    return this.requests.respond(orgId, user, requestId, dto.accept);
  }

  @Post(':orgId/shift-requests/:requestId/decide')
  decide(
    @CurrentUser() user: User,
    @Param('orgId') orgId: string,
    @Param('requestId') requestId: string,
    @Body() dto: DecideShiftRequestDto,
  ) {
    return this.requests.decide(orgId, user, requestId, dto);
  }

  @Post(':orgId/shift-requests/:requestId/cancel')
  cancel(
    @CurrentUser() user: User,
    @Param('orgId') orgId: string,
    @Param('requestId') requestId: string,
  ) {
    return this.requests.cancel(orgId, user.id, requestId);
  }
}
