import { Equals } from 'class-validator';

export class DeleteAccountDto {
  /** The person typed DELETE to confirm. */
  @Equals('DELETE', { message: 'Type DELETE to confirm.' })
  confirm: string;
}
