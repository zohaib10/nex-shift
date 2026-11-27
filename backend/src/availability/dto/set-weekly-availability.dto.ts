import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { MINUTES_PER_DAY } from '../limits';

export class AvailabilityWindowDto {
  /** 0 = Monday … 6 = Sunday. */
  @IsInt()
  @Min(0)
  @Max(6)
  weekday: number;

  @IsInt()
  @Min(0)
  @Max(MINUTES_PER_DAY - 1)
  startMinute: number;

  @IsInt()
  @Min(1)
  @Max(MINUTES_PER_DAY)
  endMinute: number;
}

/** Replaces the whole week. An empty list = not available any day. */
export class SetWeeklyAvailabilityDto {
  @IsArray()
  @ArrayMaxSize(21)
  @ValidateNested({ each: true })
  @Type(() => AvailabilityWindowDto)
  windows: AvailabilityWindowDto[];
}
