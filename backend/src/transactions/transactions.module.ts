import { Global, Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { KafkaModule } from '../kafka/kafka.module';
import { ActivityService } from './activity.service';
import { OutboxPublisher } from './outbox-publisher.service';
import { RequestTrackingInterceptor } from './request-tracking.interceptor';
import { TransactionsConsumer } from './transactions-consumer.service';
import { TransactionsController } from './transactions.controller';
import { TransactionsService } from './transactions.service';

/**
 * Transaction and activity tracking (see transactions.service.ts). Global, so
 * any service can inject TransactionsService, like PrismaService.
 */
@Global()
@Module({
  imports: [KafkaModule],
  controllers: [TransactionsController],
  providers: [
    TransactionsService,
    ActivityService,
    OutboxPublisher,
    TransactionsConsumer,
    { provide: APP_INTERCEPTOR, useClass: RequestTrackingInterceptor },
  ],
  exports: [TransactionsService],
})
export class TransactionsModule {}
