import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import type { User } from '@prisma/client';
import type { User as SupabaseUser } from '@supabase/supabase-js';
import {
  AllowDeletionPending,
  AllowUnverified,
  CurrentAccessToken,
  CurrentSupabaseUser,
  CurrentUser,
} from '../auth/auth.decorators';
import { AccountDeletionService } from './account-deletion.service';
import { DeleteAccountDto } from './dto/delete-account.dto';

/** The signed-in person's own account (beside AuthController's /auth/me). */
@Controller('auth/me')
export class AccountsController {
  constructor(private deletion: AccountDeletionService) {}

  /** What deleting the account would involve: owned orgs, sign-in needed, Apple. */
  @AllowUnverified()
  @Get('deletion')
  deletionPreview(
    @CurrentUser() user: User,
    @CurrentSupabaseUser() supabaseUser: SupabaseUser,
    @CurrentAccessToken() token: string,
  ) {
    return this.deletion.preview(user, supabaseUser, token);
  }

  /** Delete the account. Repeat the call to finish one that's pending. */
  @AllowUnverified()
  @AllowDeletionPending()
  @HttpCode(HttpStatus.OK)
  @Delete()
  deleteAccount(
    @CurrentUser() user: User,
    @CurrentSupabaseUser() supabaseUser: SupabaseUser,
    @CurrentAccessToken() token: string,
    @Body() dto: DeleteAccountDto,
  ) {
    return this.deletion.deleteAccount(user, supabaseUser, token, dto.confirm);
  }
}
