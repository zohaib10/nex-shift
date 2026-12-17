import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsIn,
  IsISO8601,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { CLIENT_ACTIONS } from '../transaction-event';

/** One event from an app. Identity, source and platform come from the request, never from here. */
export class ActivityEventDto {
  /** The app's id for this event; a retried batch sends the same one. */
  @IsUUID()
  eventId: string;

  @IsIn([...CLIENT_ACTIONS])
  action: string;

  /** When it happened on the device. */
  @IsISO8601({ strict: true })
  timestamp: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  organizationId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  locationId?: string;

  /** The app's session: one per launch (phone) or tab (web). */
  @IsOptional()
  @Matches(/^[A-Za-z0-9-]{8,64}$/)
  sessionId?: string;

  /** IANA zone, e.g. America/Los_Angeles. */
  @IsOptional()
  @Matches(/^[A-Za-z0-9_+\-/]{1,64}$/)
  timezone?: string;

  @IsOptional()
  @Matches(/^[0-9A-Za-z .+-]{1,32}$/)
  osVersion?: string;

  /** Only allowlisted keys are kept (see activity.ts); the rest are dropped. */
  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}

/** POST /transactions/activity: up to 50 events per request. */
export class ActivityBatchDto {
  @ValidateNested({ each: true })
  @Type(() => ActivityEventDto)
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  events: ActivityEventDto[];
}
