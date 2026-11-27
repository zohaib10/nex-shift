import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AddUnavailableDateDto } from './dto/add-unavailable-date.dto';
import { SetWeeklyAvailabilityDto } from './dto/set-weekly-availability.dto';
import { MAX_DATE_DAYS_AHEAD, MAX_WINDOWS_PER_DAY } from './limits';
import { conflictsWithAvailability } from './availability-check';
import { addDays, dateKeyIn } from '../common/zoned-time';

const WINDOW_SELECT = {
  weekday: true,
  startMinute: true,
  endMinute: true,
} as const;
const DATE_SELECT = { id: true, date: true, note: true } as const;

/** The day before today in UTC, so every timezone's "today" is still included. */
function earliestDate(): string {
  return new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
}

/** When people can work: weekly hours and one-off dates they can't. */
@Injectable()
export class AvailabilityService {
  constructor(private prisma: PrismaService) {}

  /** The caller's own availability, with upcoming unavailable dates. */
  async getMine(userId: string) {
    const [user, windows, dates] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { availabilitySetAt: true },
      }),
      this.prisma.availabilityWindow.findMany({
        where: { userId },
        select: WINDOW_SELECT,
        orderBy: [{ weekday: 'asc' }, { startMinute: 'asc' }],
      }),
      this.prisma.unavailableDate.findMany({
        where: { userId, date: { gte: earliestDate() } },
        select: DATE_SELECT,
        orderBy: { date: 'asc' },
      }),
    ]);
    return {
      isSet: !!user?.availabilitySetAt,
      windows,
      unavailableDates: dates,
    };
  }

  async setWeekly(userId: string, dto: SetWeeklyAvailabilityDto) {
    const byDay = new Map<
      number,
      { startMinute: number; endMinute: number }[]
    >();
    for (const w of dto.windows) {
      if (w.endMinute <= w.startMinute) {
        throw new BadRequestException(
          'Each time range must end after it starts',
        );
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

    await this.prisma.$transaction([
      this.prisma.availabilityWindow.deleteMany({ where: { userId } }),
      this.prisma.availabilityWindow.createMany({
        data: dto.windows.map((w) => ({ userId, ...w })),
      }),
      this.prisma.user.update({
        where: { id: userId },
        data: { availabilitySetAt: new Date() },
      }),
    ]);
    return this.getMine(userId);
  }

  async addDate(userId: string, dto: AddUnavailableDateDto) {
    const date = new Date(`${dto.date}T00:00:00Z`);
    if (isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== dto.date) {
      throw new BadRequestException('Enter a real date');
    }
    if (dto.date < earliestDate()) {
      throw new BadRequestException("Dates in the past can't be added");
    }
    if (date.getTime() > Date.now() + MAX_DATE_DAYS_AHEAD * 86_400_000) {
      throw new BadRequestException(
        `Dates can be at most ${MAX_DATE_DAYS_AHEAD} days ahead`,
      );
    }
    try {
      return await this.prisma.unavailableDate.create({
        data: { userId, date: dto.date, note: dto.note?.trim() || null },
        select: DATE_SELECT,
      });
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      ) {
        throw new ConflictException("You've already added that date");
      }
      throw e;
    }
  }

  async removeDate(userId: string, id: string) {
    const { count } = await this.prisma.unavailableDate.deleteMany({
      where: { id, userId },
    });
    if (!count) throw new NotFoundException('Date not found');
    return { success: true };
  }

  /** Whether a shift for this person falls outside their availability (used by ShiftsService). */
  async conflicts(userId: string, startsAt: Date, endsAt: Date, tz: string) {
    const [user, windows, dates] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { availabilitySetAt: true },
      }),
      this.prisma.availabilityWindow.findMany({
        where: { userId },
        select: WINDOW_SELECT,
      }),
      this.prisma.unavailableDate.findMany({
        where: {
          userId,
          date: {
            gte: addDays(dateKeyIn(startsAt, tz), -1),
            lte: addDays(dateKeyIn(endsAt, tz), 1),
          },
        },
        select: { date: true },
      }),
    ]);
    return conflictsWithAvailability(
      {
        isSet: !!user?.availabilitySetAt,
        windows,
        dates: dates.map((d) => d.date),
      },
      startsAt,
      endsAt,
      tz,
    );
  }

  /**
   * Availability for everyone who can be scheduled at a location (its staff
   * and managers, plus org admins), with unavailable dates in [from, to].
   */
  async forLocation(
    orgId: string,
    locationId: string,
    from: string,
    to: string,
  ) {
    const [locationRows, adminRows] = await Promise.all([
      this.prisma.locationMember.findMany({
        where: { locationId },
        select: { userId: true },
      }),
      this.prisma.orgMember.findMany({
        where: { orgId, role: { in: ['owner', 'admin'] } },
        select: { userId: true },
      }),
    ]);
    const userIds = [
      ...new Set([...locationRows, ...adminRows].map((r) => r.userId)),
    ];

    const [users, windows, dates] = await Promise.all([
      this.prisma.user.findMany({
        where: { id: { in: userIds } },
        select: { id: true, availabilitySetAt: true },
      }),
      this.prisma.availabilityWindow.findMany({
        where: { userId: { in: userIds } },
        select: { userId: true, ...WINDOW_SELECT },
        orderBy: [{ weekday: 'asc' }, { startMinute: 'asc' }],
      }),
      this.prisma.unavailableDate.findMany({
        where: { userId: { in: userIds }, date: { gte: from, lte: to } },
        select: { userId: true, ...DATE_SELECT },
        orderBy: { date: 'asc' },
      }),
    ]);

    return users.map((u) => ({
      userId: u.id,
      isSet: !!u.availabilitySetAt,
      windows: windows
        .filter((w) => w.userId === u.id)
        .map(({ weekday, startMinute, endMinute }) => ({
          weekday,
          startMinute,
          endMinute,
        })),
      unavailableDates: dates
        .filter((d) => d.userId === u.id)
        .map(({ id, date, note }) => ({ id, date, note })),
    }));
  }
}
