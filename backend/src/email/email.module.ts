import { Global, Module } from '@nestjs/common';
import { EmailService } from './email.service';

//email module
@Global()
@Module({
  providers: [EmailService],
  exports: [EmailService],
})
export class EmailModule {}
