import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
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
import { ShiftRequestsService } from './shift-requests.service';
import { findOverlap, isQualified } from './shift-checks';
import { OPEN_REQUEST_STATUSES } from './shift-request';
import {
  isOrgAdmin,
  normalizeLocationRole,
  normalizeOrgRole,
} from '../organizations/roles';
import { CreateShiftDto } from './dto/create-shift.dto';
import { UpdateShiftDto } from './dto/update-shift.dto';
import { MAX_SHIFT_HOURS, VISIBLE_TO_STAFF } from './shift-status';
import { TransactionsService } from '../transactions/transactions.service';
import { changedFields, toJson } from '../transactions/transaction-event';

/** What a shift event records: ids, times and status. Never notes (free text). */
const shiftState = (s: {
  userId: string | null;
  positionId: string | null;
  startsAt: Date;
  endsAt: Date;
  status?: string;
}) =>
  toJson({
    userId: s.userId,
    positionId: s.positionId,
    startsAt: s.startsAt,
    endsAt: s.endsAt,
    status: s.status,
  })!;

const SHIFT_SELECT = {
  id: true,
  locationId: true,
  userId: true,
  positionId: true,
  startsAt: true,
  endsAt: true,
  notes: true,
  status: true,
  cancelledAt: true,
  noShowAt: true,
  responseStatus: true,
  respondedAt: true,
  declinedBy: { select: { id: true, firstName: true, lastName: true } },
  user: { select: { id: true, firstName: true, lastName: true } },
  position: { select: { id: true, name: true, color: true } },
  // Open requests on the shift, as the requester's or as the other side of a swap.
  requests: {
    where: { status: { in: OPEN_REQUEST_STATUSES } },
    select: { id: true, type: true, status: true },
  },
  swapRequests: {
    where: { status: { in: OPEN_REQUEST_STATUSES } },
    select: { id: true, type: true, status: true },
  },
} as const;

/** The fields a shift is checked on, after an update is applied. */
interface ShiftDraft {
  id?: string;
  orgId: string;
  locationId: string;
  userId: string | null;
  positionId: string | null;
  startsAt: Date;
  endsAt: Date;
}

/** Shifts at a location, and who can be scheduled there. */
@Injectable()
export class ShiftsService {
  private readonly logger = new Logger(ShiftsService.name);

  constructor(
    private prisma: PrismaService,
    private access: OrgAccessService,
    private availability: AvailabilityService,
    private notify: ShiftNotificationsService,
    private requests: ShiftRequestsService,
    private events: TransactionsService,
  ) {}

  /**
   * Shifts overlapping [from, to). Managers and admins get every shift at the
   * locations they manage; everyone gets their own published and cancelled shifts.
   */
  async list(
    orgId: string,
    userId: string,
    range: { from: Date; to: Date },
    locationId?: string,
  ) {
    const role = await this.access.getOrgRole(orgId, userId);
    const managed = await this.access.managedLocationIds(orgId, userId, role);
    const own: Prisma.ShiftWhereInput = {
      userId,
      status: { in: VISIBLE_TO_STAFF },
    };

    let scope: Prisma.ShiftWhereInput;
    if (locationId && managed.includes(locationId)) {
      scope = { locationId };
    } else if (locationId) {
      const member = await this.prisma.locationMember.findUnique({
        where: { locationId_userId: { locationId, userId } },
      });
      if (!member) throw new NotFoundException('Location not found');
      scope = { locationId, ...own };
    } else {
      scope = { OR: [{ locationId: { in: managed } }, own] };
    }

    return this.prisma.shift.findMany({
      where: {
        orgId,
        startsAt: { lt: range.to },
        endsAt: { gt: range.from },
        ...scope,
      },
      select: SHIFT_SELECT,
      orderBy: { startsAt: 'asc' },
    });
  }

  /**
   * People who can be scheduled at a location: its staff and managers, plus the
   * org's admins (who work everywhere). `isAdmin` lets the grid hide admins
   * who have no shifts.
   */
  async roster(orgId: string, locationId: string) {
    const [locationRows, adminRows, positionRows] = await Promise.all([
      this.prisma.locationMember.findMany({
        where: { locationId },
        select: { userId: true, role: true },
      }),
      this.prisma.orgMember.findMany({
        where: { orgId, role: { in: ['owner', 'admin'] } },
        select: { userId: true },
      }),
      this.prisma.memberPosition.findMany({
        where: { position: { orgId } },
        select: {
          userId: true,
          position: { select: { id: true, name: true, color: true } },
        },
        orderBy: { position: { name: 'asc' } },
      }),
    ]);

    const roleByUser = new Map<string, 'admin' | 'manager' | 'staff'>();
    for (const r of locationRows)
      roleByUser.set(r.userId, normalizeLocationRole(r.role));
    for (const a of adminRows) roleByUser.set(a.userId, 'admin');

    const users = await this.prisma.user.findMany({
      where: { id: { in: [...roleByUser.keys()] }, deletedAt: null },
      select: { id: true, firstName: true, lastName: true },
      orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
    });

    return users.map((u) => ({
      userId: u.id,
      firstName: u.firstName,
      lastName: u.lastName,
      role: roleByUser.get(u.id)!,
      positions: positionRows
        .filter((p) => p.userId === u.id)
        .map((p) => p.position),
    }));
  }

  async create(orgId: string, createdById: string, dto: CreateShiftDto) {
    const draft: ShiftDraft = {
      orgId,
      locationId: dto.locationId,
      userId: dto.userId ?? null,
      positionId: dto.positionId ?? null,
      startsAt: new Date(dto.startsAt),
      endsAt: new Date(dto.endsAt),
    };
    const location = await this.validate(draft);
    const response = await this.responseFields(draft, location.timezone);
    const id = randomUUID();
    const [created] = await this.prisma.$transaction([
      this.prisma.shift.create({
        data: {
          id,
          ...draft,
          ...response,
          notes: dto.notes?.trim() || null,
          createdById,
        },
        select: SHIFT_SELECT,
      }),
      this.events.outbox({
        action: 'SHIFT_CREATED',
        userId: createdById,
        targetUserId: draft.userId ?? undefined,
        organizationId: orgId,
        locationId: draft.locationId,
        entityType: 'SHIFT',
        entityId: id,
        newState: shiftState({ ...draft, status: 'draft' }),
        metadata: {
          open: !draft.userId,
          needsResponse: !!response.responseStatus,
        },
      }),
    ]);
    this.logger.log(
      `shift: created id=${created.id} org=${orgId} location=${draft.locationId} by=${createdById} open=${!draft.userId}`,
    );
    return created;
  }

  /** Editing a published shift keeps it published. Cancelled shifts can't be edited. */
  async update(
    orgId: string,
    actorId: string,
    shiftId: string,
    dto: UpdateShiftDto,
  ) {
    const shift = await this.findManaged(orgId, actorId, shiftId);
    if (shift.status === 'cancelled') {
      throw new BadRequestException("A cancelled shift can't be edited");
    }
    const draft: ShiftDraft = {
      id: shift.id,
      orgId,
      locationId: shift.locationId,
      userId: dto.userId === undefined ? shift.userId : dto.userId,
      positionId:
        dto.positionId === undefined ? shift.positionId : dto.positionId,
      startsAt: dto.startsAt ? new Date(dto.startsAt) : shift.startsAt,
      endsAt: dto.endsAt ? new Date(dto.endsAt) : shift.endsAt,
    };
    const location = await this.validate(draft);
    const reassigned = draft.userId !== shift.userId;
    const retimed =
      draft.startsAt.getTime() !== shift.startsAt.getTime() ||
      draft.endsAt.getTime() !== shift.endsAt.getTime();
    // A new person or new times means asking again (or not needing to).
    const reassessed = reassigned || retimed;
    // Published shifts tell the people affected; load the old assignee first.
    const before =
      shift.status === 'published' && reassessed
        ? await this.notify.load(shift.id)
        : null;
    const response = reassessed
      ? await this.responseFields(draft, location.timezone)
      : {};
    const previousState = shiftState(shift);
    const newState = shiftState({ ...draft, status: shift.status });
    const [updated] = await this.prisma.$transaction([
      this.prisma.shift.update({
        where: { id: shift.id },
        data: {
          ...response,
          userId: draft.userId,
          positionId: draft.positionId,
          startsAt: draft.startsAt,
          endsAt: draft.endsAt,
          ...(dto.notes !== undefined
            ? { notes: dto.notes?.trim() || null }
            : {}),
        },
        select: SHIFT_SELECT,
      }),
      this.events.outbox({
        action: 'SHIFT_UPDATED',
        userId: actorId,
        targetUserId: draft.userId ?? undefined,
        organizationId: orgId,
        locationId: shift.locationId,
        entityType: 'SHIFT',
        entityId: shift.id,
        previousState,
        newState,
        metadata: {
          changedFields: changedFields(previousState, newState),
          reassigned,
          retimed,
          notesChanged: dto.notes !== undefined,
        },
      }),
    ]);
    // A request made against the old person or times no longer applies.
    if (reassessed) await this.requests.closeForShift(shift.id);
    this.logger.log(
      `shift: updated id=${shift.id} org=${orgId} by=${actorId} status=${shift.status} reassigned=${reassigned} retimed=${retimed}`,
    );

    if (before) {
      const after = await this.notify.load(shift.id);
      if (after && reassigned) {
        if (before.user)
          await this.notify.changed('unassigned', before, before.user);
        if (after.user) await this.notify.changed('assigned', after);
      } else if (after && retimed) {
        await this.notify.changed('updated', after, after.user, before);
      }
    }
    return updated;
  }

  async remove(orgId: string, actorId: string, shiftId: string) {
    const shift = await this.findManaged(orgId, actorId, shiftId);
    // Loaded before deleting: the email needs the assignee and times.
    const forEmail =
      shift.status === 'published' ? await this.notify.load(shift.id) : null;
    await this.prisma.$transaction([
      this.prisma.shift.delete({ where: { id: shift.id } }),
      this.events.outbox({
        action: 'SHIFT_DELETED',
        userId: actorId,
        targetUserId: shift.userId ?? undefined,
        organizationId: orgId,
        locationId: shift.locationId,
        entityType: 'SHIFT',
        entityId: shift.id,
        previousState: shiftState(shift),
      }),
    ]);
    this.logger.log(
      `shift: deleted id=${shift.id} org=${orgId} by=${actorId} status=${shift.status}`,
    );
    if (forEmail) await this.notify.changed('removed', forEmail);
    return { success: true };
  }

  /** Published shifts are cancelled, not deleted, so the assignee sees it. Drafts are just deleted. */
  async cancel(orgId: string, actorId: string, shiftId: string) {
    const shift = await this.findManaged(orgId, actorId, shiftId);
    if (shift.status !== 'published') {
      throw new BadRequestException('Only published shifts can be cancelled');
    }
    if (shift.endsAt <= new Date()) {
      throw new BadRequestException("A shift that's over can't be cancelled");
    }
    const [cancelled] = await this.prisma.$transaction([
      this.prisma.shift.update({
        where: { id: shift.id },
        data: { status: 'cancelled', cancelledAt: new Date() },
        select: SHIFT_SELECT,
      }),
      this.events.outbox({
        action: 'SHIFT_CANCELLED',
        userId: actorId,
        targetUserId: shift.userId ?? undefined,
        organizationId: orgId,
        locationId: shift.locationId,
        entityType: 'SHIFT',
        entityId: shift.id,
        previousState: { status: shift.status },
        newState: { status: 'cancelled' },
      }),
    ]);
    await this.requests.closeForShift(shift.id);
    this.logger.log(
      `shift: cancelled id=${shift.id} org=${orgId} by=${actorId}`,
    );
    const forEmail = await this.notify.load(shift.id);
    if (forEmail) await this.notify.changed('cancelled', forEmail);
    return cancelled;
  }

  /** Mark (or unmark) that the assignee didn't turn up. Only once the shift has started. */
  async setNoShow(
    orgId: string,
    actorId: string,
    shiftId: string,
    noShow: boolean,
  ) {
    const shift = await this.findManaged(orgId, actorId, shiftId);
    if (shift.status !== 'published' || !shift.userId) {
      throw new BadRequestException(
        'Only a published shift with someone assigned can be a no-show',
      );
    }
    if (noShow && shift.startsAt > new Date()) {
      throw new BadRequestException(
        "A shift can't be a no-show before it starts",
      );
    }
    this.logger.log(
      `shift: no-show ${noShow ? 'marked' : 'cleared'} id=${shift.id} org=${orgId} by=${actorId}`,
    );
    const [marked] = await this.prisma.$transaction([
      this.prisma.shift.update({
        where: { id: shift.id },
        data: { noShowAt: noShow ? new Date() : null },
        select: SHIFT_SELECT,
      }),
      this.events.outbox({
        action: 'SHIFT_NO_SHOW_UPDATED',
        userId: actorId,
        targetUserId: shift.userId,
        organizationId: orgId,
        locationId: shift.locationId,
        entityType: 'SHIFT',
        entityId: shift.id,
        previousState: { noShow: !!shift.noShowAt },
        newState: { noShow },
      }),
    ]);
    return marked;
  }

  /**
   * The assignee accepts or declines a shift outside their availability,
   * before it starts. Declining makes it an open shift again.
   */
  async respond(
    orgId: string,
    userId: string,
    shiftId: string,
    accept: boolean,
  ) {
    const shift = await this.prisma.shift.findFirst({
      where: { id: shiftId, orgId, userId, status: 'published' },
    });
    if (!shift) throw new NotFoundException('Shift not found');
    if (shift.responseStatus !== 'pending') {
      throw new BadRequestException("This shift doesn't need a response");
    }
    if (shift.startsAt <= new Date()) {
      throw new BadRequestException(
        'This shift has started, so it can no longer be declined',
      );
    }
    const [answered] = await this.prisma.$transaction([
      this.prisma.shift.update({
        where: { id: shift.id },
        data: accept
          ? { responseStatus: 'accepted', respondedAt: new Date() }
          : {
              responseStatus: 'declined',
              respondedAt: new Date(),
              declinedById: userId,
              userId: null,
            },
        select: SHIFT_SELECT,
      }),
      this.events.outbox({
        action: accept ? 'SHIFT_ACCEPTED' : 'SHIFT_DECLINED',
        userId,
        organizationId: orgId,
        locationId: shift.locationId,
        entityType: 'SHIFT',
        entityId: shift.id,
        previousState: { responseStatus: 'pending', userId },
        newState: accept
          ? { responseStatus: 'accepted', userId }
          : { responseStatus: 'declined', userId: null },
      }),
    ]);
    this.logger.log(
      `shift: ${accept ? 'accepted' : 'declined'} by assignee id=${shift.id} org=${orgId} user=${userId}`,
    );
    if (!accept) await this.requests.closeForShift(shift.id);
    if (!accept && answered.declinedBy) {
      await this.notify.declined(shift.id, answered.declinedBy);
    }
    return answered;
  }

  /** Whether the assignee must accept: only when the shift is outside their availability. */
  private async responseFields(s: ShiftDraft, timezone: string | null) {
    const conflict =
      !!s.userId &&
      (await this.availability.conflicts(
        s.userId,
        s.startsAt,
        s.endsAt,
        timezone || 'UTC',
      ));
    return {
      responseStatus: conflict ? 'pending' : null,
      respondedAt: null,
      declinedById: null,
    };
  }

  /** Publishes the drafts and emails each person their new shifts. */
  async publish(orgId: string, locationId: string, from: Date, to: Date) {
    const drafts = await this.prisma.shift.findMany({
      where: {
        orgId,
        locationId,
        status: 'draft',
        startsAt: { gte: from, lt: to },
      },
      select: { id: true },
    });
    const ids = drafts.map((d) => d.id);
    const [{ count }] = await this.prisma.$transaction([
      this.prisma.shift.updateMany({
        where: { id: { in: ids }, status: 'draft' },
        data: { status: 'published' },
      }),
      this.events.outbox({
        action: 'SCHEDULE_PUBLISHED',
        organizationId: orgId,
        locationId,
        entityType: 'LOCATION',
        entityId: locationId,
        metadata: {
          shiftCount: ids.length,
          from: from.toISOString(),
          to: to.toISOString(),
        },
      }),
    ]);
    this.logger.log(
      `shift: published count=${count} org=${orgId} location=${locationId}`,
    );
    await this.notify.published(ids);
    return { published: count };
  }

  /** The shift, if the caller manages its location. 404 otherwise. */
  private async findManaged(orgId: string, actorId: string, shiftId: string) {
    const shift = await this.prisma.shift.findFirst({
      where: { id: shiftId, orgId },
    });
    if (!shift) throw new NotFoundException('Shift not found');
    await this.access.assertCanManageLocation(orgId, shift.locationId, actorId);
    return shift;
  }

  /** Checks a shift's fields; returns its location. */
  private async validate(s: ShiftDraft) {
    if (isNaN(s.startsAt.getTime()) || isNaN(s.endsAt.getTime())) {
      throw new BadRequestException('Enter a valid start and end time');
    }
    if (s.endsAt <= s.startsAt) {
      throw new BadRequestException('The shift must end after it starts');
    }
    if (s.endsAt.getTime() - s.startsAt.getTime() > MAX_SHIFT_HOURS * 3.6e6) {
      throw new BadRequestException(
        `A shift can be at most ${MAX_SHIFT_HOURS} hours`,
      );
    }

    const location = await this.prisma.location.findFirst({
      where: { id: s.locationId, orgId: s.orgId },
    });
    if (!location) throw new NotFoundException('Location not found');

    if (s.positionId) {
      const position = await this.prisma.position.findFirst({
        where: { id: s.positionId, orgId: s.orgId },
      });
      if (!position) throw new NotFoundException('Position not found');
    }

    if (!s.userId) return location;
    const user = await this.prisma.user.findUnique({
      where: { id: s.userId },
      select: { firstName: true },
    });
    const name = user?.firstName || 'This person';
    await this.assertWorksAt(s, name);

    if (s.positionId) {
      if (!(await isQualified(this.prisma, s.positionId, s.userId))) {
        throw new BadRequestException(
          `${name} isn't set up for this position. Add it on the Team page first.`,
        );
      }
    }

    const overlap = await findOverlap(this.prisma, {
      orgId: s.orgId,
      userId: s.userId,
      startsAt: s.startsAt,
      endsAt: s.endsAt,
      excludeIds: s.id ? [s.id] : [],
    });
    if (overlap) {
      throw new ConflictException(
        `${name} already has a shift that overlaps this time`,
      );
    }
    return location;
  }

  /** The assignee must work at the location, or be an org admin. */
  private async assertWorksAt(s: ShiftDraft, name: string) {
    const [orgMember, locationMember] = await Promise.all([
      this.prisma.orgMember.findUnique({
        where: { orgId_userId: { orgId: s.orgId, userId: s.userId! } },
      }),
      this.prisma.locationMember.findUnique({
        where: {
          locationId_userId: { locationId: s.locationId, userId: s.userId! },
        },
      }),
    ]);
    if (!orgMember) throw new NotFoundException('Member not found');
    if (!locationMember && !isOrgAdmin(normalizeOrgRole(orgMember.role))) {
      throw new ForbiddenException(`${name} doesn't work at this location`);
    }
  }
}
