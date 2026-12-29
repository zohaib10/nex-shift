import { Module } from '@nestjs/common';
import { OrgAccessService } from './org-access.service';
import { OrgOwnershipService } from './org-ownership.service';
import { OrganizationsController } from './organizations.controller';
import { OrganizationsService } from './organizations.service';

@Module({
  controllers: [OrganizationsController],
  providers: [OrganizationsService, OrgAccessService, OrgOwnershipService],
  // Locations, invites and members modules use these access checks; the AI
  // assistant also reads the person's locations through OrganizationsService.
  exports: [OrgAccessService, OrganizationsService],
})
export class OrganizationsModule {}
