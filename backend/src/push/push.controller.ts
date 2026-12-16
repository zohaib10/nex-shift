import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Put,
} from '@nestjs/common';
import type { User } from '@prisma/client';
import { AllowUnverified, CurrentUser } from '../auth/auth.decorators';
import {
  RegisterPushDeviceDto,
  UnregisterPushDeviceDto,
} from './dto/push-device.dto';
import { PushService } from './push.service';

/** The signed-in person's phones (beside AuthController's /auth/me). */
@Controller('auth/me/push-devices')
export class PushController {
  constructor(private push: PushService) {}

  /** The app calls this after sign-in and on each launch; safe to repeat. */
  @HttpCode(HttpStatus.OK)
  @Put()
  register(@CurrentUser() user: User, @Body() dto: RegisterPushDeviceDto) {
    return this.push.register(user.id, dto.token, dto.platform);
  }

  /**
   * Called as someone signs out, while their session still works: this phone,
   * or (`everywhere`, for a sign-out that ends every session) all of theirs.
   * Allowed before email verification, since that also signs the app out.
   * Only ever the caller's own devices.
   */
  @AllowUnverified()
  @HttpCode(HttpStatus.OK)
  @Delete()
  unregister(@CurrentUser() user: User, @Body() dto: UnregisterPushDeviceDto) {
    return dto.everywhere
      ? this.push.unregisterAll(user.id)
      : this.push.unregister(user.id, dto.token!);
  }
}
