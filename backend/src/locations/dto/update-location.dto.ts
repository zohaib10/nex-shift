import { AddLocationDto } from './add-location.dto';

/**
 * Editing a location takes the full address again, like adding one: the
 * timezone is worked out from it afresh.
 */
export class UpdateLocationDto extends AddLocationDto {}
