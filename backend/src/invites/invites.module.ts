import { Module } from '@nestjs/common';
import { OrganizationsModule } from '../organizations/organizations.module';
import { InvitesController } from './invites.controller';
import { InvitesService } from './invites.service';

@Module({
  imports: [OrganizationsModule],
  controllers: [InvitesController],
  providers: [InvitesService],
  // The AI assistant sends invites through it.
  exports: [InvitesService],
})
export class InvitesModule {}
