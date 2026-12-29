import { Module } from '@nestjs/common';
import { OrganizationsModule } from '../organizations/organizations.module';
import { LocationsController } from './locations.controller';
import { LocationsService } from './locations.service';

@Module({
  imports: [OrganizationsModule],
  controllers: [LocationsController],
  providers: [LocationsService],
  // The AI assistant adds locations and sets opening hours through it.
  exports: [LocationsService],
})
export class LocationsModule {}
