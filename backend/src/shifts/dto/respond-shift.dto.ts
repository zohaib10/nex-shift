import { IsBoolean } from 'class-validator';

/** The assignee's answer to a shift outside their availability. */
export class RespondShiftDto {
  @IsBoolean()
  accept: boolean;
}
