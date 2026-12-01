import { BadRequestException } from '@nestjs/common';
import { IsInt, Max, Min } from 'class-validator';

/**
 * Weekly time ranges, used for a person's availability and a location's
 * opening hours. Minutes from midnight in the location's local time.
 */
export const MINUTES_PER_DAY = 1440;
/** Time ranges per day (split shifts, a lunch closure). */
export const MAX_WINDOWS_PER_DAY = 3;

export class WeeklyWindowDto {
  /** 0 = Monday … 6 = Sunday. */
  @IsInt()
  @Min(0)
  @Max(6)
  weekday: number;

  @IsInt()
  @Min(0)
  @Max(MINUTES_PER_DAY - 1)
  startMinute: number;

  /** May be 1440: open until midnight. */
  @IsInt()
  @Min(1)
  @Max(MINUTES_PER_DAY)
  endMinute: number;
}

/** Each range ends after it starts; at most a few per day, none overlapping. */
export function assertValidWeek(windows: WeeklyWindowDto[]) {
  const byDay = new Map<number, WeeklyWindowDto[]>();
  for (const w of windows) {
    if (w.endMinute <= w.startMinute) {
      throw new BadRequestException('Each time range must end after it starts');
    }
    byDay.set(w.weekday, [...(byDay.get(w.weekday) ?? []), w]);
  }
  for (const ranges of byDay.values()) {
    if (ranges.length > MAX_WINDOWS_PER_DAY) {
      throw new BadRequestException(
        `At most ${MAX_WINDOWS_PER_DAY} time ranges per day`,
      );
    }
    const sorted = [...ranges].sort((a, b) => a.startMinute - b.startMinute);
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i].startMinute < sorted[i - 1].endMinute) {
        throw new BadRequestException("Time ranges on a day can't overlap");
      }
    }
  }
}
