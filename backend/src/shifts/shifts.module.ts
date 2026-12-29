import { Module } from '@nestjs/common';
import { OrganizationsModule } from '../organizations/organizations.module';
import { AvailabilityModule } from '../availability/availability.module';
import { PushModule } from '../push/push.module';
import { ShiftsController } from './shifts.controller';
import { ShiftsService } from './shifts.service';
import { ShiftNotificationsService } from './shift-notifications.service';
import { ShiftRequestsController } from './shift-requests.controller';
import { ShiftRequestsService } from './shift-requests.service';

@Module({
  imports: [OrganizationsModule, AvailabilityModule, PushModule],
  controllers: [ShiftsController, ShiftRequestsController],
  providers: [ShiftsService, ShiftNotificationsService, ShiftRequestsService],
  // The AI assistant reads schedules and requests through these.
  exports: [ShiftNotificationsService, ShiftsService, ShiftRequestsService],
})
export class ShiftsModule {}
