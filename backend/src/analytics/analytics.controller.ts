import { Controller, Get, Param, Query } from '@nestjs/common';
import type { User } from '@prisma/client';
import { CurrentUser } from '../auth/auth.decorators';
import { parseAnalyticsQuery } from '../common/parse-analytics-query';
import { AnalyticsService, MAX_ANALYTICS_DAYS } from './analytics.service';

type AnalyticsParams = {
  from?: string;
  to?: string;
  locationId?: string;
  positionId?: string;
};

/**
 * One route per Analytics tab. The service checks access itself (admins:
 * every location; managers: the locations they manage; staff: 403), since
 * the scope depends on the query.
 */
@Controller('organizations')
export class AnalyticsController {
  constructor(private analytics: AnalyticsService) {}

  @Get(':orgId/analytics/overview')
  overview(
    @CurrentUser() user: User,
    @Param('orgId') orgId: string,
    @Query() q: AnalyticsParams,
  ) {
    return this.analytics.overview(
      orgId,
      user.id,
      parseAnalyticsQuery(q, MAX_ANALYTICS_DAYS),
    );
  }

  @Get(':orgId/analytics/scheduling')
  scheduling(
    @CurrentUser() user: User,
    @Param('orgId') orgId: string,
    @Query() q: AnalyticsParams,
  ) {
    return this.analytics.scheduling(
      orgId,
      user.id,
      parseAnalyticsQuery(q, MAX_ANALYTICS_DAYS),
    );
  }

  @Get(':orgId/analytics/team')
  team(
    @CurrentUser() user: User,
    @Param('orgId') orgId: string,
    @Query() q: AnalyticsParams,
  ) {
    return this.analytics.team(
      orgId,
      user.id,
      parseAnalyticsQuery(q, MAX_ANALYTICS_DAYS),
    );
  }

  @Get(':orgId/analytics/requests')
  requests(
    @CurrentUser() user: User,
    @Param('orgId') orgId: string,
    @Query() q: AnalyticsParams,
  ) {
    return this.analytics.requests(
      orgId,
      user.id,
      parseAnalyticsQuery(q, MAX_ANALYTICS_DAYS),
    );
  }
}
