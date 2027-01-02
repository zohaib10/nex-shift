import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { AnalyticsModule } from '../analytics/analytics.module';
import { AvailabilityModule } from '../availability/availability.module';
import { InvitesModule } from '../invites/invites.module';
import { LocationsModule } from '../locations/locations.module';
import { MembersModule } from '../members/members.module';
import { OrganizationsModule } from '../organizations/organizations.module';
import { PositionsModule } from '../positions/positions.module';
import { ShiftsModule } from '../shifts/shifts.module';
import { AiActionsService } from './actions/ai-actions.service';
import { AiConversationService } from './ai-conversation.service';
import { AiTipsService } from './ai-tips.service';
import { AiThrottlerGuard } from './ai-throttler.guard';
import { AiToolsService } from './ai-tools.service';
import { AiController } from './ai.controller';
import { AiService } from './ai.service';

/**
 * The AI assistant (/ai/...), shared by the web and phone apps. Its tools
 * read, and its confirmed changes write, through the domain services below,
 * so access rules and business events stay where they are.
 */
@Module({
  imports: [
    OrganizationsModule,
    ShiftsModule,
    AvailabilityModule,
    MembersModule,
    PositionsModule,
    LocationsModule,
    InvitesModule,
    AnalyticsModule,
    ThrottlerModule.forRoot([
      {
        ttl: 60_000,
        limit: Number(process.env.AI_RATE_LIMIT_PER_MINUTE ?? 20),
      },
    ]),
  ],
  controllers: [AiController],
  providers: [
    AiService,
    AiConversationService,
    AiToolsService,
    AiActionsService,
    AiTipsService,
    AiThrottlerGuard,
  ],
})
export class AiModule {}
