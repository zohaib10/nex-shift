import { randomUUID } from 'crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { TransactionsService } from '../transactions/transactions.service';
import { AddUnavailableDateDto } from './dto/add-unavailable-date.dto';
import { SetWeeklyAvailabilityDto } from './dto/set-weekly-availability.dto';
import { MAX_DATE_DAYS_AHEAD } from './limits';
import { assertValidWeek } from '../common/weekly-windows';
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
  constructor(
    private prisma: PrismaService,
    private events: TransactionsService,
  ) {}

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
    assertValidWeek(dto.windows);

    await this.prisma.$transaction([
      this.prisma.availabilityWindow.deleteMany({ where: { userId } }),
      this.prisma.availabilityWindow.createMany({
        data: dto.windows.map((w) => ({ userId, ...w })),
      }),
      this.prisma.user.update({
        where: { id: userId },
        data: { availabilitySetAt: new Date() },
      }),
      this.events.outbox({
        action: 'AVAILABILITY_UPDATED',
        userId,
        entityType: 'AVAILABILITY',
        entityId: userId,
        newState: { windows: dto.windows.map((w) => ({ ...w })) },
        metadata: { windowCount: dto.windows.length },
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
      const id = randomUUID();
      const [created] = await this.prisma.$transaction([
        this.prisma.unavailableDate.create({
          data: { id, userId, date: dto.date, note: dto.note?.trim() || null },
          select: DATE_SELECT,
        }),
        // The note is free text: only whether there is one.
        this.events.outbox({
          action: 'UNAVAILABLE_DATE_ADDED',
          userId,
          entityType: 'UNAVAILABLE_DATE',
          entityId: id,
          newState: { date: dto.date, hasNote: !!dto.note?.trim() },
        }),
      ]);
      return created;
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
    // Interactive, so nothing is recorded when there was nothing to remove.
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.unavailableDate.deleteMany({
        where: { id, userId },
      });
      if (!count) throw new NotFoundException('Date not found');
      await this.events.recordWithinTransaction(tx, {
        action: 'UNAVAILABLE_DATE_REMOVED',
        userId,
        entityType: 'UNAVAILABLE_DATE',
        entityId: id,
      });
    });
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
