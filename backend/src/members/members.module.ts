import { Module } from '@nestjs/common';
import { OrganizationsModule } from '../organizations/organizations.module';
import { MembersController } from './members.controller';
import { MembersService } from './members.service';

@Module({
  imports: [OrganizationsModule],
  controllers: [MembersController],
  providers: [MembersService],
  // The AI assistant lists members through it.
  exports: [MembersService],
})
export class MembersModule {}
