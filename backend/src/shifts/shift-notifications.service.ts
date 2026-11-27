import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { EmailService } from '../email/email.service';
import { describeShiftTime } from '../common/zoned-time';
import { schedulePublishedEmail } from '../email/templates/schedule-published.email';
import {
  shiftChangedEmail,
  type ShiftChange,
} from '../email/templates/shift-changed.email';
import { shiftDeclinedEmail } from '../email/templates/shift-declined.email';
import type { EmailShiftLine } from '../email/templates/shift-lines';

const EMAIL_SHIFT_SELECT = {
  id: true,
  startsAt: true,
  endsAt: true,
  status: true,
  responseStatus: true,
  userId: true,
  locationId: true,
  user: { select: { email: true, firstName: true, lastName: true } },
  position: { select: { name: true } },
  location: {
    select: {
      name: true,
      timezone: true,
      org: { select: { id: true, name: true } },
    },
  },
} as const;

/** A shift with what its emails need. Load it before a change that loses data (delete, reassign). */
export type EmailShift = NonNullable<
  Awaited<ReturnType<ShiftNotificationsService['load']>>
>;

/**
 * Emails about shifts. Only shifts that haven't ended are worth telling
 * anyone about. Sending never throws: a failed email is logged and the
 * action that triggered it still succeeds.
 */
@Injectable()
export class ShiftNotificationsService {
  private readonly logger = new Logger(ShiftNotificationsService.name);

  constructor(
    private prisma: PrismaService,
    private email: EmailService,
  ) {}

  load(shiftId: string) {
    return this.prisma.shift.findUnique({
      where: { id: shiftId },
      select: EMAIL_SHIFT_SELECT,
    });
  }

  /** One email per person, listing their shifts from this publish. */
  async published(shiftIds: string[]) {
    const shifts = await this.prisma.shift.findMany({
      where: {
        id: { in: shiftIds },
        userId: { not: null },
        endsAt: { gt: new Date() },
      },
      select: EMAIL_SHIFT_SELECT,
      orderBy: { startsAt: 'asc' },
    });
    const byUser = new Map<string, EmailShift[]>();
    for (const s of shifts)
      byUser.set(s.userId!, [...(byUser.get(s.userId!) ?? []), s]);

    for (const list of byUser.values()) {
      const { user, location } = list[0];
      if (!user) continue;
      const lines = list.map((s) => this.line(s));
      // Shifts they need to answer go first.
      lines.sort(
        (a, b) => Number(!!b.needsResponse) - Number(!!a.needsResponse),
      );
      await this.trySend(
        user.email,
        schedulePublishedEmail({
          firstName: user.firstName,
          orgName: location.org.name,
          shifts: lines,
        }),
      );
    }
  }

  /** Tell someone about a change to a published shift of theirs. */
  async changed(
    change: ShiftChange,
    shift: EmailShift,
    to: { email: string; firstName: string } | null = shift.user,
    previous?: { startsAt: Date; endsAt: Date },
  ) {
    if (!to || shift.endsAt <= new Date()) return;
    const tz = shift.location.timezone || 'UTC';
    const was =
      previous && describeShiftTime(previous.startsAt, previous.endsAt, tz);
    await this.trySend(
      to.email,
      shiftChangedEmail({
        firstName: to.firstName,
        orgName: shift.location.org.name,
        change,
        shift: this.line(shift),
        previousTime: was ? `${was.day}, ${was.time}` : undefined,
      }),
    );
  }

  /** Tell the location's managers (or, with none, the org's admins) that a shift was declined. */
  async declined(
    shiftId: string,
    declinedBy: { firstName: string; lastName: string },
  ) {
    const shift = await this.load(shiftId);
    if (!shift) return;
    const managers = await this.prisma.locationMember.findMany({
      where: { locationId: shift.locationId, role: 'manager' },
      select: { userId: true },
    });
    const ids = managers.length
      ? managers.map((m) => m.userId)
      : (
          await this.prisma.orgMember.findMany({
            where: {
              orgId: shift.location.org.id,
              role: { in: ['owner', 'admin'] },
            },
            select: { userId: true },
          })
        ).map((m) => m.userId);
    const recipients = await this.prisma.user.findMany({
      where: { id: { in: ids }, deletedAt: null },
      select: { email: true, firstName: true },
    });
    const name = `${declinedBy.firstName} ${declinedBy.lastName}`.trim();
    for (const r of recipients) {
      await this.trySend(
        r.email,
        shiftDeclinedEmail({
          managerFirstName: r.firstName,
          declinedByName: name,
          shift: this.line(shift),
        }),
      );
    }
  }

  private line(s: EmailShift): EmailShiftLine {
    const { day, time } = describeShiftTime(
      s.startsAt,
      s.endsAt,
      s.location.timezone || 'UTC',
    );
    return {
      day,
      time,
      locationName: s.location.name,
      positionName: s.position?.name ?? null,
      needsResponse: s.responseStatus === 'pending',
    };
  }

  private async trySend(
    to: string,
    content: { subject: string; html: string; text: string },
  ) {
    try {
      await this.email.send({ to, ...content });
    } catch (e) {
      this.logger.error(
        `Couldn't send "${content.subject}" to ${to}: ${(e as Error).message}`,
      );
    }
  }
}
