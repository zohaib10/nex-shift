import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import type { User } from '@prisma/client';
import { CurrentUser } from '../auth/auth.decorators';
import { ActivityService } from './activity.service';
import { ActivityBatchDto } from './dto/activity-batch.dto';

@Controller('transactions')
export class TransactionsController {
  constructor(private activity: ActivityService) {}

  /**
   * The apps' activity events, in batches. Answers once they're checked and
   * queued (202), without waiting for Kafka. `collected: false` means
   * tracking is off on this server; the apps then stop sending.
   */
  @HttpCode(HttpStatus.ACCEPTED)
  @Post('activity')
  ingest(@CurrentUser() user: User, @Body() dto: ActivityBatchDto) {
    return this.activity.ingest(user, dto);
  }
}
