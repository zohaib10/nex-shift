import { Module } from '@nestjs/common';
import { AppleModule } from '../apple/apple.module';
import { ShiftsModule } from '../shifts/shifts.module';
import { AccountsController } from './accounts.controller';
import { AccountDeletionService } from './account-deletion.service';

@Module({
  imports: [AppleModule, ShiftsModule],
  controllers: [AccountsController],
  providers: [AccountDeletionService],
  exports: [AccountDeletionService],
})
export class AccountsModule {}
