import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import type { User } from '@prisma/client';
import { CurrentAccessToken, CurrentUser } from '../auth/auth.decorators';
import { CreateOrgDto } from './dto/create-org.dto';
import { DeleteOrganizationDto } from './dto/delete-organization.dto';
import { TransferOwnershipDto } from './dto/transfer-ownership.dto';
import { ValidatePromoDto } from './dto/validate-promo.dto';
import { UpdateOrgDto } from './dto/update-org.dto';
import { OrganizationsService } from './organizations.service';
import { OrgOwnershipService } from './org-ownership.service';

// Locations, invites and members live in their own modules under the same
// /organizations path; see locations/, invites/ and members/.
@Controller('organizations')
export class OrganizationsController {
  constructor(
    private organizations: OrganizationsService,
    private ownership: OrgOwnershipService,
  ) {}

  @Post()
  create(@CurrentUser() user: User, @Body() dto: CreateOrgDto) {
    return this.organizations.createOrg(user.id, dto);
  }

  @HttpCode(HttpStatus.OK)
  @Post('validate-promo')
  validatePromo(@Body() dto: ValidatePromoDto) {
    return this.organizations.validatePromo(dto.code);
  }

  @Get('mine')
  getMyOrgs(@CurrentUser() user: User) {
    return this.organizations.getUserOrgs(user.id);
  }

  /** Owners and admins: the organization's name, industry, phone and website. */
  @Patch(':orgId')
  update(
    @CurrentUser() user: User,
    @Param('orgId') orgId: string,
    @Body() dto: UpdateOrgDto,
  ) {
    return this.organizations.updateOrg(orgId, user.id, dto);
  }

  @Get('membership')
  hasMembership(@CurrentUser() user: User) {
    return this.organizations.hasMembership(user.id);
  }

  /** Owner only, recent sign-in: hand the organization to an admin. */
  @HttpCode(HttpStatus.OK)
  @Post(':orgId/transfer-ownership')
  transferOwnership(
    @CurrentUser() user: User,
    @CurrentAccessToken() token: string,
    @Param('orgId') orgId: string,
    @Body() dto: TransferOwnershipDto,
  ) {
    return this.ownership.transferOwnership(orgId, user.id, dto.userId, token);
  }

  /** Owner only, recent sign-in: delete the organization and all its data. */
  @Delete(':orgId')
  deleteOrganization(
    @CurrentUser() user: User,
    @CurrentAccessToken() token: string,
    @Param('orgId') orgId: string,
    @Body() dto: DeleteOrganizationDto,
  ) {
    return this.ownership.deleteOrganization(
      orgId,
      user.id,
      dto.confirmName,
      token,
    );
  }
}
