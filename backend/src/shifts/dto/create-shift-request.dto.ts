import {
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { SHIFT_REQUEST_TYPES, type ShiftRequestType } from '../shift-request';

/** The caller asks to change one of their own shifts. */
export class CreateShiftRequestDto {
  @IsString()
  shiftId: string;

  @IsIn(SHIFT_REQUEST_TYPES)
  type: ShiftRequestType;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;

  /** time_change only: the times asked for. */
  @ValidateIf((o: CreateShiftRequestDto) => o.type === 'time_change')
  @IsISO8601()
  startsAt?: string;

  @ValidateIf((o: CreateShiftRequestDto) => o.type === 'time_change')
  @IsISO8601()
  endsAt?: string;

  /** swap only: the coworker's shift to take in exchange. */
  @ValidateIf((o: CreateShiftRequestDto) => o.type === 'swap')
  @IsString()
  targetShiftId?: string;
}
