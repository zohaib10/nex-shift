import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class StoreAppleAuthorizationDto {
  /** The one-time code from the iOS Sign in with Apple sheet (valid five minutes). */
  @IsString()
  @IsNotEmpty()
  @MaxLength(2048)
  authorizationCode: string;
}
