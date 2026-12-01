import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';

/** A manager approves or denies a request, optionally saying why. */
export class DecideShiftRequestDto {
  @IsBoolean()
  approve: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}
