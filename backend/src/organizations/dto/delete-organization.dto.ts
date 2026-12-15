import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class DeleteOrganizationDto {
  /** The organization's name, typed to confirm. */
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  confirmName: string;
}
