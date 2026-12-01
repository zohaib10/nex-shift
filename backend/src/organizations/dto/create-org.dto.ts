import { IsString, IsNotEmpty, IsOptional, Matches } from 'class-validator';

export class CreateOrgDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsNotEmpty()
  type: string;

  @IsString()
  @IsOptional()
  typeOther?: string;

  @IsString()
  @IsOptional()
  phone?: string;

  @IsString()
  @IsOptional()
  website?: string;

  @IsString()
  @IsNotEmpty()
  locationName: string;

  @IsString()
  @IsNotEmpty({ message: 'Street address is required' })
  address: string;

  @IsString()
  @IsNotEmpty({ message: 'City is required' })
  city: string;

  /** 2-letter state code; the location's timezone comes from it. */
  @Matches(/^[A-Za-z]{2}$/, { message: 'State must be a 2-letter code' })
  state: string;

  /** 5-digit US ZIP; the location's timezone comes from it. */
  @Matches(/^\d{5}$/, { message: 'ZIP must be 5 digits' })
  zip: string;

  @IsString()
  @IsOptional()
  promoId?: string;
}
