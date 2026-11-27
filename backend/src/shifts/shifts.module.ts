import { Module } from '@nestjs/common';
import { OrganizationsModule } from '../organizations/organizations.module';
import { AvailabilityModule } from '../availability/availability.module';
import { ShiftsController } from './shifts.controller';
import { ShiftsService } from './shifts.service';
import { ShiftNotificationsService } from './shift-notifications.service';

@Module({
  imports: [OrganizationsModule, AvailabilityModule],
  controllers: [ShiftsController],
  providers: [ShiftsService, ShiftNotificationsService],
})
export class ShiftsModule {}
