import { IsArray, IsIn, IsOptional } from 'class-validator';
import {
  DASHBOARD_CARDS,
  NIA_ONBOARDING,
  PUSH_CATEGORIES,
  type DashboardCard,
  type NiaOnboarding,
  type PushCategory,
} from '../preferences';

export class UpdatePreferencesDto {
  /** Replaces the full list of hidden cards. */
  @IsOptional()
  @IsArray()
  @IsIn(DASHBOARD_CARDS, { each: true })
  hiddenDashboardCards?: DashboardCard[];

  /** Replaces the full list of muted push categories. */
  @IsOptional()
  @IsArray()
  @IsIn(PUSH_CATEGORIES, { each: true })
  mutedPushCategories?: PushCategory[];

  /** The welcome screen's answer; null shows the welcome again. */
  @IsOptional()
  @IsIn(NIA_ONBOARDING)
  niaOnboarding?: NiaOnboarding | null;
}
