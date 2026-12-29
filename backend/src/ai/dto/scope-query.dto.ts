import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsUUID, Matches, Max, Min } from 'class-validator';

/** A conversation scope in a query string: none, an organization, or one of its locations. */
export class ScopeQueryDto {
  @IsOptional()
  @IsUUID()
  orgId?: string;

  @IsOptional()
  @IsUUID()
  locationId?: string;
}

export class ListConversationsQueryDto extends ScopeQueryDto {
  /** The last id of the previous page. */
  @IsOptional()
  @IsUUID()
  cursor?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}

export class MessagesQueryDto {
  /** The `nextBefore` of the previous page: older messages than that. */
  @IsOptional()
  @Matches(/^\d{1,19}$/)
  before?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}
