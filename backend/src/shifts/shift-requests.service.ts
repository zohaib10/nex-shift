import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { OrgAccessService } from '../organizations/org-access.service';
import { AvailabilityService } from '../availability/availability.service';
import { ShiftNotificationsService } from './shift-notifications.service';
import { CreateShiftRequestDto } from './dto/create-shift-request.dto';
import { DecideShiftRequestDto } from './dto/decide-shift-request.dto';
import { findOverlap, isQualified } from './shift-checks';
import { MAX_SHIFT_HOURS } from './shift-status';
import { OPEN_REQUEST_STATUSES, SWAP_LOOKAHEAD_DAYS } from './shift-request';
import { TransactionsService } from '../transactions/transactions.service';
import {
  toJson,
  type TransactionAction,
} from '../transactions/transaction-event';

const PERSON = { select: { id: true, firstName: true, lastName: true } };

const SHIFT_SUMMARY = {
  id: true,
  locationId: true,
  userId: true,
  positionId: true,
  startsAt: true,
  endsAt: true,
  status: true,
  position: { select: { id: true, name: true, color: true } },
  user: PERSON,
} as const;

const REQUEST_SELECT = {
  id: true,
  locationId: true,
  type: true,
  status: true,
  reason: true,
  proposedStartsAt: true,
  proposedEndsAt: true,
  coworkerRespondedAt: true,
  decidedAt: true,
  decisionNote: true,
  createdAt: true,
  requester: PERSON,
  targetUser: PERSON,
  decidedBy: PERSON,
  shift: { select: SHIFT_SUMMARY },
  targetShift: { select: SHIFT_SUMMARY },
} as const;

/** The fields a swap is checked on. */
interface SwapSide {
  id: string;
  orgId: string;
  userId: string | null;
  positionId: string | null;
  startsAt: Date;
  endsAt: Date;
}

interface Actor {
  id: string;
  firstName: string;
  lastName: string;
}

const fullName = (p: { firstName: string; lastName: string }) =>
  `${p.firstName} ${p.lastName}`.trim();

/**
 * Staff asking to change their published shifts: time off, different times,
 * or a swap with a coworker. See shift-request.ts for how a request moves.
 */
@Injectable()
export class ShiftRequestsService {
  private readonly logger = new Logger(ShiftRequestsService.name);

  constructor(
    private prisma: PrismaService,
    private access: OrgAccessService,
    private availability: AvailabilityService,
    private notify: ShiftNotificationsService,
    private events: TransactionsService,
  ) {}

  /**
   * Requests the caller made or was asked to swap into, plus, at locations
   * they manage, every request that reached a manager. Swaps the coworker
   * hasn't agreed to stay between the two of them.
   */
  async list(orgId: string, userId: string, locationId?: string) {
    const role = await this.access.getOrgRole(orgId, userId);
    const managed = await this.access.managedLocationIds(orgId, userId, role);
    return this.prisma.shiftRequest.findMany({
      where: {
        orgId,
        ...(locationId ? { locationId } : {}),
        OR: [
          { requesterId: userId },
          { targetUserId: userId },
          {
            locationId: { in: managed },
            status: { in: ['pending', 'approved', 'denied', 'cancelled'] },
            NOT: { type: 'swap', coworkerRespondedAt: null },
          },
        ],
      },
      select: REQUEST_SELECT,
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
  }

  /**
   * Coworkers' shifts the caller could swap their shift for: same location,
   * published, in the next few weeks, each person set up for the other's
   * position, and neither double-booked by the trade. Availability doesn't
   * rule a shift out; it's flagged so they can choose.
   */
  async swapOptions(orgId: string, userId: string, shiftId: string) {
    const shift = await this.ownShift(orgId, userId, shiftId);
    await this.assertNoOpenRequest(shift.id);
    const now = new Date();
    const openRequest = { some: { status: { in: OPEN_REQUEST_STATUSES } } };
    const candidates = await this.prisma.shift.findMany({
      where: {
        orgId,
        locationId: shift.locationId,
        status: 'published',
        userId: { not: null, notIn: [userId] },
        startsAt: {
          gt: now,
          lt: new Date(now.getTime() + SWAP_LOOKAHEAD_DAYS * 86_400_000),
        },
        NOT: [{ requests: openRequest }, { swapRequests: openRequest }],
      },
      select: SHIFT_SUMMARY,
      orderBy: { startsAt: 'asc' },
    });
    const tz = shift.location.timezone || 'UTC';

    const options = await Promise.all(
      candidates.map(async (c) => {
        if (await this.swapProblem({ ...shift, orgId }, { ...c, orgId })) {
          return null;
        }
        const [youUnavailable, theyUnavailable] = await Promise.all([
          this.availability.conflicts(userId, c.startsAt, c.endsAt, tz),
          this.availability.conflicts(
            c.userId!,
            shift.startsAt,
            shift.endsAt,
            tz,
          ),
        ]);
        return { shift: c, youUnavailable, theyUnavailable };
      }),
    );
    return options.filter((o) => o !== null);
  }

  async create(orgId: string, userId: string, dto: CreateShiftRequestDto) {
    const shift = await this.ownShift(orgId, userId, dto.shiftId);
    await this.assertNoOpenRequest(shift.id);
    const base = {
      orgId,
      locationId: shift.locationId,
      type: dto.type,
      shiftId: shift.id,
      requesterId: userId,
      reason: dto.reason?.trim() || null,
    };

    if (dto.type === 'time_off') {
      const created = await this.createWithEvent({
        ...base,
        status: 'pending',
      });
      this.logRequest('created', created);
      await this.notify.requestSubmitted(created.id);
      return created;
    }

    if (dto.type === 'time_change') {
      const startsAt = new Date(dto.startsAt!);
      const endsAt = new Date(dto.endsAt!);
      this.assertValidTimes(startsAt, endsAt);
      if (
        startsAt.getTime() === shift.startsAt.getTime() &&
        endsAt.getTime() === shift.endsAt.getTime()
      ) {
        throw new BadRequestException('Pick times different from the shift');
      }
      await this.assertFree(orgId, userId, startsAt, endsAt, [shift.id], 'You');
      const created = await this.createWithEvent({
        ...base,
        status: 'pending',
        proposedStartsAt: startsAt,
        proposedEndsAt: endsAt,
      });
      this.logRequest('created', created);
      await this.notify.requestSubmitted(created.id);
      return created;
    }

    const target = await this.prisma.shift.findFirst({
      where: {
        id: dto.targetShiftId,
        orgId,
        locationId: shift.locationId,
        status: 'published',
      },
    });
    if (!target?.userId || target.userId === userId) {
      throw new NotFoundException('Shift not found');
    }
    if (target.startsAt <= new Date()) {
      throw new BadRequestException(
        "That shift has started, so it can't be swapped",
      );
    }
    await this.assertNoOpenRequest(
      target.id,
      'That shift already has a pending request',
    );
    const problem = await this.swapProblem({ ...shift, orgId }, target);
    if (problem) throw new ConflictException(problem);

    const created = await this.createWithEvent({
      ...base,
      status: 'awaiting_coworker',
      targetShiftId: target.id,
      targetUserId: target.userId,
    });
    this.logRequest('created', created);
    await this.notify.swapProposed(created.id);
    return created;
  }

  /** The coworker agrees (it goes to a manager) or turns the swap down. */
  async respond(
    orgId: string,
    actor: Actor,
    requestId: string,
    accept: boolean,
  ) {
    const r = await this.prisma.shiftRequest.findFirst({
      where: {
        id: requestId,
        orgId,
        targetUserId: actor.id,
        status: 'awaiting_coworker',
      },
      include: { shift: true, targetShift: true },
    });
    if (!r) throw new NotFoundException('Request not found');

    if (!accept) {
      const declined = await this.updateWithEvent(
        r,
        { status: 'declined', coworkerRespondedAt: new Date() },
        'SHIFT_SWAP_DECLINED',
        actor.id,
      );
      this.logRequest('coworker declined', declined, actor.id);
      await this.notify.requestAnswered(r.id, 'declined', fullName(actor));
      return declined;
    }

    await this.assertSwapStillValid(r);
    const accepted = await this.updateWithEvent(
      r,
      { status: 'pending', coworkerRespondedAt: new Date() },
      'SHIFT_SWAP_ACCEPTED',
      actor.id,
    );
    this.logRequest('coworker agreed', accepted, actor.id);
    await this.notify.requestSubmitted(r.id);
    await this.notify.swapAgreed(r.id);
    return accepted;
  }

  /**
   * A manager of the shift's location approves or denies. Approving checks
   * everything again (the schedule may have moved on) and changes the shifts.
   */
  async decide(
    orgId: string,
    actor: Actor,
    requestId: string,
    dto: DecideShiftRequestDto,
  ) {
    const r = await this.prisma.shiftRequest.findFirst({
      where: { id: requestId, orgId },
      include: { shift: true, targetShift: true },
    });
    if (!r) throw new NotFoundException('Request not found');
    await this.access.assertCanManageLocation(orgId, r.locationId, actor.id);
    if (r.status !== 'pending') {
      throw new BadRequestException(
        r.status === 'awaiting_coworker'
          ? 'This swap is still waiting on the coworker'
          : 'This request has already been answered',
      );
    }

    const decision = {
      decidedById: actor.id,
      decidedAt: new Date(),
      decisionNote: dto.note?.trim() || null,
    };
    if (!dto.approve) {
      const denied = await this.updateWithEvent(
        r,
        { status: 'denied', ...decision },
        'SHIFT_REQUEST_DENIED',
        actor.id,
      );
      this.logRequest('denied', denied, actor.id);
      await this.notify.requestAnswered(r.id, 'denied', fullName(actor));
      return denied;
    }

    const changes = await this.changesFor(r).catch((e: Error) => {
      this.logger.warn(
        `request: approve refused id=${r.id} org=${orgId} by=${actor.id}: ${e.message}`,
      );
      throw e;
    });
    const [approved] = await this.prisma.$transaction([
      this.prisma.shiftRequest.update({
        where: { id: r.id },
        data: { status: 'approved', ...decision },
        select: REQUEST_SELECT,
      }),
      ...changes.map((c) => this.prisma.shift.update(c)),
      this.events.outbox(
        requestEvent(r, 'SHIFT_REQUEST_APPROVED', actor.id, 'approved', {
          shiftsChanged: changes.length,
        }),
      ),
    ]);
    this.logRequest('approved', approved, actor.id);
    await this.notify.requestAnswered(r.id, 'approved', fullName(actor));
    return approved;
  }

  /** The requester withdraws a request nobody has answered yet. */
  async cancel(orgId: string, userId: string, requestId: string) {
    const r = await this.prisma.shiftRequest.findFirst({
      where: {
        id: requestId,
        orgId,
        requesterId: userId,
        status: { in: OPEN_REQUEST_STATUSES },
      },
    });
    if (!r) throw new NotFoundException('Request not found');
    const withdrawn = await this.updateWithEvent(
      r,
      { status: 'cancelled' },
      'SHIFT_REQUEST_CANCELLED',
      userId,
    );
    this.logRequest('withdrawn', withdrawn, userId);
    return withdrawn;
  }

  /**
   * Withdraw open requests on a shift a manager just changed, cancelled or
   * reassigned (or that was declined), so nothing is approved against an old version.
   */
  async closeForShift(shiftId: string) {
    const { count } = await this.prisma.shiftRequest.updateMany({
      where: {
        status: { in: OPEN_REQUEST_STATUSES },
        OR: [{ shiftId }, { targetShiftId: shiftId }],
      },
      data: { status: 'cancelled' },
    });
    if (count) {
      this.logger.log(
        `request: ${count} closed because shift ${shiftId} changed`,
      );
    }
  }

  /** Creates a request and its SHIFT_REQUEST_CREATED event together. */
  private async createWithEvent(
    data: Omit<Prisma.ShiftRequestUncheckedCreateInput, 'id'>,
  ) {
    const id = randomUUID();
    const [created] = await this.prisma.$transaction([
      this.prisma.shiftRequest.create({
        data: { ...data, id },
        select: REQUEST_SELECT,
      }),
      this.events.outbox({
        action: 'SHIFT_REQUEST_CREATED',
        userId: data.requesterId,
        targetUserId: data.targetUserId ?? undefined,
        organizationId: data.orgId,
        locationId: data.locationId,
        entityType: 'SHIFT_REQUEST',
        entityId: id,
        newState: toJson({
          type: data.type,
          status: data.status,
          shiftId: data.shiftId,
          targetShiftId: data.targetShiftId,
          proposedStartsAt: data.proposedStartsAt,
          proposedEndsAt: data.proposedEndsAt,
        }),
        metadata: { type: data.type },
      }),
    ]);
    return created;
  }

  /** Moves a request to a new status, with its event, together. */
  private async updateWithEvent(
    r: RequestRef,
    data: Prisma.ShiftRequestUncheckedUpdateInput & { status: string },
    action: TransactionAction,
    actorId: string,
  ) {
    const [updated] = await this.prisma.$transaction([
      this.prisma.shiftRequest.update({
        where: { id: r.id },
        data,
        select: REQUEST_SELECT,
      }),
      this.events.outbox(requestEvent(r, action, actorId, data.status)),
    ]);
    return updated;
  }

  /** One log line per request event: ids, type and status only. */
  private logRequest(
    event: string,
    r: {
      id: string;
      type: string;
      status: string;
      locationId: string;
      requester: { id: string };
    },
    actorId?: string,
  ) {
    this.logger.log(
      `request: ${event} id=${r.id} type=${r.type} status=${r.status} location=${r.locationId} requester=${r.requester.id}${actorId ? ` by=${actorId}` : ''}`,
    );
  }

  /** The shift updates approving `r` makes. Throws if it no longer can be. */
  private async changesFor(
    r: Prisma.ShiftRequestGetPayload<{
      include: { shift: true; targetShift: true };
    }>,
  ): Promise<Prisma.ShiftUpdateArgs[]> {
    const { shift } = r;
    this.assertStillTheirs(shift, r.requesterId);
    const noResponseNeeded = {
      responseStatus: null,
      respondedAt: null,
      declinedById: null,
    };

    if (r.type === 'time_off') {
      return [
        {
          where: { id: shift.id },
          data: { userId: null, ...noResponseNeeded },
        },
      ];
    }

    if (r.type === 'time_change') {
      const startsAt = r.proposedStartsAt!;
      const endsAt = r.proposedEndsAt!;
      this.assertValidTimes(startsAt, endsAt);
      await this.assertFree(
        r.orgId,
        r.requesterId,
        startsAt,
        endsAt,
        [shift.id],
        'They',
      );
      // They asked for these times, so there's nothing to accept.
      return [
        {
          where: { id: shift.id },
          data: { startsAt, endsAt, ...noResponseNeeded },
        },
      ];
    }

    const target = await this.assertSwapStillValid(r);
    return [
      {
        where: { id: shift.id },
        data: { userId: target.userId, ...noResponseNeeded },
      },
      {
        where: { id: target.id },
        data: { userId: r.requesterId, ...noResponseNeeded },
      },
    ];
  }

  /** Both shifts are still with the same people, not started, and still a valid trade. */
  private async assertSwapStillValid(
    r: Prisma.ShiftRequestGetPayload<{
      include: { shift: true; targetShift: true };
    }>,
  ) {
    this.assertStillTheirs(r.shift, r.requesterId);
    if (!r.targetShift || !r.targetUserId) {
      throw new ConflictException('The other shift no longer exists');
    }
    this.assertStillTheirs(r.targetShift, r.targetUserId);
    const problem = await this.swapProblem(r.shift, r.targetShift);
    if (problem) throw new ConflictException(problem);
    return r.targetShift;
  }

  private assertStillTheirs(
    shift: { userId: string | null; status: string; startsAt: Date },
    userId: string,
  ) {
    if (shift.status !== 'published' || shift.userId !== userId) {
      throw new ConflictException(
        'The schedule changed since this request was made',
      );
    }
    if (shift.startsAt <= new Date()) {
      throw new BadRequestException(
        'This shift has already started, so it can no longer be changed',
      );
    }
  }

  /**
   * Why two people can't trade these shifts, or null if they can: each must
   * be set up for the other's position, and neither may end up double-booked.
   */
  private async swapProblem(
    mine: SwapSide,
    theirs: SwapSide,
  ): Promise<string | null> {
    const me = mine.userId!;
    const them = theirs.userId!;
    const both = [mine.id, theirs.id];
    const [meQualified, themQualified, meBusy, themBusy] = await Promise.all([
      isQualified(this.prisma, theirs.positionId, me),
      isQualified(this.prisma, mine.positionId, them),
      findOverlap(this.prisma, {
        orgId: mine.orgId,
        userId: me,
        startsAt: theirs.startsAt,
        endsAt: theirs.endsAt,
        excludeIds: both,
      }),
      findOverlap(this.prisma, {
        orgId: mine.orgId,
        userId: them,
        startsAt: mine.startsAt,
        endsAt: mine.endsAt,
        excludeIds: both,
      }),
    ]);
    if (!meQualified || !themQualified) {
      return 'You can only swap with someone in the same position';
    }
    if (meBusy) return 'The requester already has a shift at that time';
    if (themBusy) return 'The coworker already has a shift at that time';
    return null;
  }

  /** The caller's own published shift that hasn't started. */
  private async ownShift(orgId: string, userId: string, shiftId: string) {
    const shift = await this.prisma.shift.findFirst({
      where: { id: shiftId, orgId, userId, status: 'published' },
      include: { location: { select: { timezone: true } } },
    });
    if (!shift) throw new NotFoundException('Shift not found');
    if (shift.startsAt <= new Date()) {
      throw new BadRequestException(
        "This shift has started, so it can't be changed",
      );
    }
    return shift;
  }

  private async assertNoOpenRequest(
    shiftId: string,
    message = 'This shift already has a pending request',
  ) {
    const open = await this.prisma.shiftRequest.findFirst({
      where: {
        status: { in: OPEN_REQUEST_STATUSES },
        OR: [{ shiftId }, { targetShiftId: shiftId }],
      },
    });
    if (open) throw new ConflictException(message);
  }

  private assertValidTimes(startsAt: Date, endsAt: Date) {
    if (isNaN(startsAt.getTime()) || isNaN(endsAt.getTime())) {
      throw new BadRequestException('Enter a valid start and end time');
    }
    if (endsAt <= startsAt) {
      throw new BadRequestException('The shift must end after it starts');
    }
    if (endsAt.getTime() - startsAt.getTime() > MAX_SHIFT_HOURS * 3.6e6) {
      throw new BadRequestException(
        `A shift can be at most ${MAX_SHIFT_HOURS} hours`,
      );
    }
    if (startsAt <= new Date()) {
      throw new BadRequestException('Pick a start time in the future');
    }
  }

  private async assertFree(
    orgId: string,
    userId: string,
    startsAt: Date,
    endsAt: Date,
    excludeIds: string[],
    who: 'You' | 'They',
  ) {
    const overlap = await findOverlap(this.prisma, {
      orgId,
      userId,
      startsAt,
      endsAt,
      excludeIds,
    });
    if (overlap) {
      throw new ConflictException(
        `${who} already have another shift at that time`,
      );
    }
  }
}

type RequestRef = {
  id: string;
  orgId: string;
  locationId: string;
  type: string;
  status: string;
  requesterId: string;
  targetUserId: string | null;
};

/** A request's status change as an event: who, whose, which shift; never the reason or note (free text). */
function requestEvent(
  r: RequestRef,
  action: TransactionAction,
  actorId: string,
  status: string,
  extra: Record<string, number> = {},
) {
  return {
    action,
    userId: actorId,
    targetUserId:
      actorId === r.requesterId ? (r.targetUserId ?? undefined) : r.requesterId,
    organizationId: r.orgId,
    locationId: r.locationId,
    entityType: 'SHIFT_REQUEST',
    entityId: r.id,
    previousState: { status: r.status },
    newState: { status },
    metadata: { type: r.type, ...extra },
  };
}
