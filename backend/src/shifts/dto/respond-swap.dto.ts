import { IsBoolean } from 'class-validator';

/** The coworker agrees to a swap (it then goes to a manager) or turns it down. */
export class RespondSwapDto {
  @IsBoolean()
  accept: boolean;
}
