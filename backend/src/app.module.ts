import {
  type MiddlewareConsumer,
  Module,
  type NestModule,
} from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './prisma/prisma.module';
import { SupabaseModule } from './supabase/supabase.module';
import { EmailModule } from './email/email.module';
import { AuthModule } from './auth/auth.module';
import { OrganizationsModule } from './organizations/organizations.module';
import { LocationsModule } from './locations/locations.module';
import { InvitesModule } from './invites/invites.module';
import { MembersModule } from './members/members.module';
import { PositionsModule } from './positions/positions.module';
import { ShiftsModule } from './shifts/shifts.module';
import { AvailabilityModule } from './availability/availability.module';
import { AppleModule } from './apple/apple.module';
import { AccountsModule } from './accounts/accounts.module';
import { PushModule } from './push/push.module';
import { RequestLoggerMiddleware } from './common/request-logger.middleware';
import { KafkaModule } from './kafka/kafka.module';
import { TransactionsModule } from './transactions/transactions.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { AiModule } from './ai/ai.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    // Infrastructure (global providers)
    PrismaModule,
    SupabaseModule,
    EmailModule,
    // Domains
    AuthModule,
    OrganizationsModule,
    LocationsModule,
    InvitesModule,
    MembersModule,
    PositionsModule,
    ShiftsModule,
    AvailabilityModule,
    AppleModule,
    AccountsModule,
    PushModule,
    AiModule,
    AnalyticsModule,
    // Event tracking (Kafka; off unless KAFKA_ENABLED=true)
    KafkaModule,
    TransactionsModule,
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestLoggerMiddleware).forRoutes('*');
  }
}
