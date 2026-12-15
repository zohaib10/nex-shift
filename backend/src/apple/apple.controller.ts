import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import type { User } from '@prisma/client';
import type { User as SupabaseUser } from '@supabase/supabase-js';
import { CurrentSupabaseUser, CurrentUser } from '../auth/auth.decorators';
import { AppleService } from './apple.service';
import { StoreAppleAuthorizationDto } from './dto/store-apple-authorization.dto';

@Controller('auth/apple')
export class AppleController {
  constructor(private apple: AppleService) {}

  /** After a Sign in with Apple, the iOS app hands over its authorization code. */
  @HttpCode(HttpStatus.OK)
  @Post('authorization')
  storeAuthorization(
    @CurrentUser() user: User,
    @CurrentSupabaseUser() supabaseUser: SupabaseUser,
    @Body() dto: StoreAppleAuthorizationDto,
  ) {
    return this.apple.storeAuthorization(
      user.id,
      supabaseUser,
      dto.authorizationCode,
    );
  }
}
