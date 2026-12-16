import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { EmailService } from '../email/email.service';
import { PushService } from '../push/push.service';
import { describeShiftTime } from '../common/zoned-time';
import { schedulePublishedEmail } from '../email/templates/schedule-published.email';
import {
  shiftChangedEmail,
  type ShiftChange,
} from '../email/templates/shift-changed.email';
import { shiftDeclinedEmail } from '../email/templates/shift-declined.email';
import { shiftsOpenedEmail } from '../email/templates/shifts-opened.email';
import type { EmailShiftLine } from '../email/templates/shift-lines';
import { shiftRequestSubmittedEmail } from '../email/templates/shift-request-submitted.email';
import { shiftSwapProposedEmail } from '../email/templates/shift-swap-proposed.email';
import {
  shiftRequestAnsweredEmail,
  type ShiftRequestOutcome,
} from '../email/templates/shift-request-answered.email';

const EMAIL_SHIFT_SELECT = {
  id: true,
  startsAt: true,
  endsAt: true,
  status: true,
  responseStatus: true,
  userId: true,
  locationId: true,
  user: { select: { id: true, email: true, firstName: true, lastName: true } },
  position: { select: { name: true } },
  location: {
    select: {
      name: true,
      timezone: true,
      org: { select: { id: true, name: true } },
    },
  },
} as const;

const PERSON = {
  select: { id: true, email: true, firstName: true, lastName: true },
};

const REQUEST_EMAIL_SELECT = {
  type: true,
  reason: true,
  decisionNote: true,
  proposedStartsAt: true,
  proposedEndsAt: true,
  requester: PERSON,
  targetUser: PERSON,
  shift: { select: EMAIL_SHIFT_SELECT },
  targetShift: { select: EMAIL_SHIFT_SELECT },
} as const;

const fullName = (p: { firstName: string; lastName: string }) =>
  `${p.firstName} ${p.lastName}`.trim();

/** A shift with what its emails need. Load it before a change that loses data (delete, reassign). */
export type EmailShift = NonNullable<
  Awaited<ReturnType<ShiftNotificationsService['load']>>
>;

/** "Tue, Dec 23 · 7:00a–3:00p at Main St" */
const when = (l: EmailShiftLine) => `${l.day} · ${l.time} at ${l.locationName}`;

/** What a push says about one of your shifts changing. */
const ANSWER_TITLE: Record<ShiftRequestOutcome, string> = {
  approved: 'Request approved',
  denied: 'Request denied',
  declined: 'Swap declined',
};

const CHANGE_PUSH: Record<
  ShiftChange,
  { title: string; body: (l: EmailShiftLine) => string }
> = {
  updated: { title: 'Shift changed', body: (l) => `Now ${when(l)}` },
  cancelled: {
    title: 'Shift cancelled',
    body: (l) => `${when(l)} was cancelled. You don't need to come in.`,
  },
  removed: {
    title: 'Shift removed',
    body: (l) => `${when(l)} was taken off your schedule.`,
  },
  unassigned: {
    title: 'Shift reassigned',
    body: (l) => `${when(l)} was given to someone else.`,
  },
  assigned: {
    title: 'New shift',
    body: (l) =>
      `You're on ${when(l)}${l.needsResponse ? '. It needs your answer.' : ''}`,
  },
};

/**
 * Emails and push notifications about shifts. Only shifts that haven't ended
 * are worth telling anyone about. Sending never throws: a failed email or
 * push is logged and the action that triggered it still succeeds. Pushes go
 * through PushService, which skips categories a person muted.
 */
@Injectable()
export class ShiftNotificationsService {
  private readonly logger = new Logger(ShiftNotificationsService.name);

  constructor(
    private prisma: PrismaService,
    private email: EmailService,
    private push: PushService,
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
      const toAnswer = lines.filter((l) => l.needsResponse).length;
      await this.push.send([user.id], 'schedule', {
        title: `${location.org.name}: new schedule`,
        body: `You have ${list.length === 1 ? '1 new shift' : `${list.length} new shifts`}${toAnswer ? `, ${toAnswer} needing your answer` : ''}.`,
        url: '/schedule',
        orgId: location.org.id,
      });
    }
  }

  /** Tell someone about a change to a published shift of theirs. */
  async changed(
    change: ShiftChange,
    shift: EmailShift,
    to: { id: string; email: string; firstName: string } | null = shift.user,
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
    const copy = CHANGE_PUSH[change];
    await this.push.send([to.id], 'schedule', {
      title: copy.title,
      body: copy.body(this.line(shift)),
      url: '/schedule',
      orgId: shift.location.org.id,
    });
  }

  /** Tell the location's managers (or, with none, the org's admins) that a shift was declined. */
  async declined(
    shiftId: string,
    declinedBy: { firstName: string; lastName: string },
  ) {
    const shift = await this.load(shiftId);
    if (!shift) return;
    const recipients = await this.managersOf(shift);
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
    await this.push.send(
      recipients.map((r) => r.id),
      'manager',
      {
        title: 'Shift needs cover',
        body: `${name} declined ${when(this.line(shift))}.`,
        url: '/schedule',
        orgId: shift.location.org.id,
      },
    );
  }

  /**
   * Shifts left open because their assignee deleted their account: one email
   * per location to its managers. Call after unassigning them.
   */
  async openedByAccountDeletion(shiftIds: string[]) {
    if (!shiftIds.length) return;
    const shifts = await this.prisma.shift.findMany({
      where: { id: { in: shiftIds }, status: 'published' },
      select: EMAIL_SHIFT_SELECT,
      orderBy: { startsAt: 'asc' },
    });
    const byLocation = new Map<string, EmailShift[]>();
    for (const s of shifts) {
      byLocation.set(s.locationId, [
        ...(byLocation.get(s.locationId) ?? []),
        s,
      ]);
    }
    for (const group of byLocation.values()) {
      const recipients = await this.managersOf(group[0]);
      for (const r of recipients) {
        await this.trySend(
          r.email,
          shiftsOpenedEmail({
            managerFirstName: r.firstName,
            locationName: group[0].location.name,
            shifts: group.map((s) => this.line(s)),
          }),
        );
      }
      await this.push.send(
        recipients.map((r) => r.id),
        'manager',
        {
          title: 'Shifts need cover',
          body: `${group.length === 1 ? '1 shift' : `${group.length} shifts`} at ${group[0].location.name} ${group.length === 1 ? 'is' : 'are'} open: a team member left NexShift.`,
          url: '/schedule',
          orgId: group[0].location.org.id,
        },
      );
    }
  }

  /** A request is ready for managers: time off or a time change when made, a swap once the coworker agrees. */
  async requestSubmitted(requestId: string) {
    const r = await this.loadRequest(requestId);
    if (!r) return;
    const summary =
      r.type === 'time_off'
        ? 'time off'
        : r.type === 'time_change'
          ? `a time change to ${this.proposedTime(r)}`
          : `a shift swap with ${r.targetUser ? fullName(r.targetUser) : 'a coworker'}`;
    const managers = await this.managersOf(r.shift);
    for (const m of managers) {
      await this.trySend(
        m.email,
        shiftRequestSubmittedEmail({
          managerFirstName: m.firstName,
          requesterName: fullName(r.requester),
          summary,
          shifts: this.requestLines(r),
          reason: r.reason,
        }),
      );
    }
    await this.push.send(
      managers.map((m) => m.id),
      'manager',
      {
        title: 'Request to approve',
        body: `${fullName(r.requester)} asked for ${summary} (${this.line(r.shift).day}).`,
        url: '/requests',
        orgId: r.shift.location.org.id,
      },
    );
  }

  /** The coworker agreed to a swap: tell the requester it's now with their manager. Push only. */
  async swapAgreed(requestId: string) {
    const r = await this.loadRequest(requestId);
    if (!r?.targetUser) return;
    await this.push.send([r.requester.id], 'requests', {
      title: 'Swap agreed',
      body: `${fullName(r.targetUser)} agreed to swap. It's with your manager to approve now.`,
      url: '/requests',
      orgId: r.shift.location.org.id,
    });
  }

  /** Ask the coworker whether they'll swap. */
  async swapProposed(requestId: string) {
    const r = await this.loadRequest(requestId);
    if (!r?.targetUser || !r.targetShift) return;
    await this.trySend(
      r.targetUser.email,
      shiftSwapProposedEmail({
        firstName: r.targetUser.firstName,
        requesterName: fullName(r.requester),
        yourShift: this.line(r.targetShift),
        theirShift: this.line(r.shift),
        reason: r.reason,
      }),
    );
    await this.push.send([r.targetUser.id], 'requests', {
      title: 'Swap request',
      body: `${fullName(r.requester)} wants to swap their ${this.line(r.shift).day} shift for your ${this.line(r.targetShift).day} shift.`,
      url: '/requests',
      orgId: r.shift.location.org.id,
    });
  }

  /**
   * Tell the requester what happened. For a swap a manager decided on, the
   * coworker hears too, since their schedule was part of it.
   */
  async requestAnswered(
    requestId: string,
    outcome: ShiftRequestOutcome,
    byName: string,
  ) {
    const r = await this.loadRequest(requestId);
    if (!r) return;
    const what =
      r.type === 'time_off'
        ? 'time off'
        : r.type === 'time_change'
          ? `a time change to ${this.proposedTime(r)}`
          : `a swap with ${r.targetUser ? fullName(r.targetUser) : 'a coworker'}`;
    const shifts = this.requestLines(r);
    await this.trySend(
      r.requester.email,
      shiftRequestAnsweredEmail({
        firstName: r.requester.firstName,
        outcome,
        byName,
        summary: `your request for ${what}`,
        shifts,
        note: outcome === 'declined' ? null : r.decisionNote,
      }),
    );
    await this.push.send([r.requester.id], 'requests', {
      title: ANSWER_TITLE[outcome],
      body: `${byName} ${outcome} your request for ${what}.`,
      url: '/requests',
      orgId: r.shift.location.org.id,
    });
    if (r.type === 'swap' && r.targetUser && outcome !== 'declined') {
      await this.trySend(
        r.targetUser.email,
        shiftRequestAnsweredEmail({
          firstName: r.targetUser.firstName,
          outcome,
          byName,
          summary: `the swap with ${fullName(r.requester)}`,
          shifts,
          note: r.decisionNote,
        }),
      );
      await this.push.send([r.targetUser.id], 'requests', {
        title: ANSWER_TITLE[outcome],
        body: `${byName} ${outcome} the swap with ${fullName(r.requester)}.`,
        url: '/requests',
        orgId: r.shift.location.org.id,
      });
    }
  }

  private loadRequest(id: string) {
    return this.prisma.shiftRequest.findUnique({
      where: { id },
      select: REQUEST_EMAIL_SELECT,
    });
  }

  private requestLines(r: {
    shift: EmailShift;
    targetShift: EmailShift | null;
  }): EmailShiftLine[] {
    return [r.shift, ...(r.targetShift ? [r.targetShift] : [])].map((s) =>
      this.line(s),
    );
  }

  private proposedTime(r: {
    proposedStartsAt: Date | null;
    proposedEndsAt: Date | null;
    shift: EmailShift;
  }) {
    if (!r.proposedStartsAt || !r.proposedEndsAt) return 'new times';
    const { day, time } = describeShiftTime(
      r.proposedStartsAt,
      r.proposedEndsAt,
      r.shift.location.timezone || 'UTC',
    );
    return `${day}, ${time}`;
  }

  /** A location's managers, or the org's admins when it has none. */
  private async managersOf(shift: EmailShift) {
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
    return this.prisma.user.findMany({
      where: { id: { in: ids }, deletedAt: null },
      select: { id: true, email: true, firstName: true },
    });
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
