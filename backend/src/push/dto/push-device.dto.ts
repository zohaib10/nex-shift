import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';

/** An Expo push token, e.g. ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]. */
const EXPO_TOKEN = /^Expo(nent)?PushToken\[[\w-]+\]$/;

export class RegisterPushDeviceDto {
  @IsString()
  @MaxLength(200)
  @Matches(EXPO_TOKEN, { message: 'Not an Expo push token' })
  token: string;

  @IsIn(['ios', 'android'])
  platform: 'ios' | 'android';
}

/**
 * Sign-out: this phone (`token`), or every phone of yours (`everywhere`),
 * as a global sign-out ends every session. One of the two is required.
 */
export class UnregisterPushDeviceDto {
  @ValidateIf((o: UnregisterPushDeviceDto) => !o.everywhere)
  @IsString()
  @MaxLength(200)
  @Matches(EXPO_TOKEN, { message: 'Not an Expo push token' })
  token?: string;

  @IsOptional()
  @IsBoolean()
  everywhere?: boolean;
}
