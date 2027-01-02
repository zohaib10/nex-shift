import {
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

/** Screens the apps may name as context. */
export const AI_SCREENS = [
  'home',
  'schedule',
  'requests',
  'availability',
  'team',
  'locations',
  'positions',
  'settings',
  'analytics',
  'me',
  'other',
] as const;
export type AiScreen = (typeof AI_SCREENS)[number];

export class ChatDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(8000)
  message: string;

  @IsOptional()
  @IsUUID()
  conversationId?: string;

  @IsOptional()
  @IsUUID()
  orgId?: string;

  @IsOptional()
  @IsUUID()
  locationId?: string;

  /**
   * The app screen the person is on, as a hint for what they mean ("this
   * week" on the schedule). Never used for access.
   */
  @IsOptional()
  @IsIn(AI_SCREENS)
  screen?: AiScreen;

  /** The message was spoken and the answer will be read aloud: answer conversationally. */
  @IsOptional()
  @IsBoolean()
  voice?: boolean;
}
