import { IsUUID } from 'class-validator';

export class TransferOwnershipDto {
  /** The admin who becomes the owner. */
  @IsUUID()
  userId: string;
}
