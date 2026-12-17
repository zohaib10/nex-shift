import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

/** PATCH /organizations/:orgId: the details set at onboarding. Owners and admins. */
export class UpdateOrgDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Organization name is required' })
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Please select your industry type' })
  @MaxLength(60)
  type?: string;

  /** Only kept while the type is "Other Healthcare". */
  @IsOptional()
  @IsString()
  @MaxLength(120)
  typeOther?: string;

  /** Any US format; stored as +15551234567. Empty clears it. */
  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  /** Empty clears it. */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  website?: string;
}
