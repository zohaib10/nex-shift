import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

/** PATCH /auth/me: the person's own name and phone. Email is changed elsewhere (not yet supported). */
export class UpdateProfileDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Please enter your first name' })
  @MaxLength(60)
  firstName?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Please enter your last name' })
  @MaxLength(60)
  lastName?: string;

  /** Any US format; stored as +15551234567. Empty clears it (Google and Apple sign-ups have none). */
  @IsOptional()
  @IsString()
  @MaxLength(30)
  phoneNumber?: string;
}
