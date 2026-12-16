import { IsEmail, IsString, Matches, MinLength } from 'class-validator';

/** The app's password reset: the 6-digit code from the reset email. */
export class ResetPasswordWithCodeDto {
  @IsEmail()
  email: string;

  @Matches(/^\d{6}$/, { message: 'Enter the 6-digit code from the email' })
  code: string;

  @IsString()
  @MinLength(8, { message: 'Password must be at least 8 characters' })
  newPassword: string;
}
