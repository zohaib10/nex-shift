import { Module } from '@nestjs/common';
import { OrganizationsModule } from '../organizations/organizations.module';
import { AvailabilityController } from './availability.controller';
import { AvailabilityService } from './availability.service';

@Module({
  imports: [OrganizationsModule],
  controllers: [AvailabilityController],
  providers: [AvailabilityService],
  // ShiftsService checks new shifts against availability.
  exports: [AvailabilityService],
})
export class AvailabilityModule {}
