import { IsArray, IsIn, IsOptional } from 'class-validator';
import {
  DASHBOARD_CARDS,
  PUSH_CATEGORIES,
  type DashboardCard,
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
}
