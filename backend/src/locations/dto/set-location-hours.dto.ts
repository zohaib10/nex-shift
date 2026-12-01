import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, ValidateNested } from 'class-validator';
import { WeeklyWindowDto } from '../../common/weekly-windows';

/** Replaces the location's whole week. A day with no ranges = closed. */
export class SetLocationHoursDto {
  @IsArray()
  @ArrayMaxSize(21)
  @ValidateNested({ each: true })
  @Type(() => WeeklyWindowDto)
  windows: WeeklyWindowDto[];
}
