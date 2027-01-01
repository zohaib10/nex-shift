import { Injectable } from '@nestjs/common';
import { addDays, dateKeyIn, describeShiftTime } from '../common/zoned-time';
import { PrismaService } from '../prisma/prisma.service';
import { OrgAccessService } from '../organizations/org-access.service';
import { isOrgAdmin } from '../organizations/roles';
import type { NiaOnboarding } from '../auth/preferences';
import { AiConversationService } from './ai-conversation.service';
import { coverageGaps } from './tools/coverage';

export interface GuideStep {
  key: string;
  title: string;
  done: boolean;
  /** What tapping the step asks the assistant. */
  prompt: string;
}

export interface Suggestion {
  key: string;
  message: string;
  prompt: string;
}

const LOOKAHEAD_DAYS = 14;
const plural = (n: number, one: string, many = `${one}s`) =>
  `${n} ${n === 1 ? one : many}`;

/**
 * The assistant's setup guide and the mascot's suggestions, worked out from
 * the database with plain rules: no model call, so they cost nothing and
 * can't invent anything. Scoped like a conversation (none, an organization,
 * or a location) and checked the same way; managers see suggestions only for
 * locations they manage, staff only their own.
 */
@Injectable()
export class AiTipsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: OrgAccessService,
    private readonly conversations: AiConversationService,
  ) {}

  async tips(userId: string, scope: { orgId?: string; locationId?: string }) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        email: true,
        emailVerified: true,
        hiddenDashboardCards: true,
        availabilitySetAt: true,
        niaOnboarding: true,
      },
    });
    const dismissed = !!user?.hiddenDashboardCards.includes('assistantGuide');
    const intent = (user?.niaOnboarding ?? null) as NiaOnboarding | null;
    const [memberships, invitations] = await Promise.all([
      this.prisma.orgMember.count({ where: { userId } }),
      user?.emailVerified ? this.invitations(user.email) : Promise.resolve([]),
    ]);
    const base = {
      dismissed,
      intent,
      // A new person: the welcome until they've said how they'll use NexShift.
      welcome: memberships === 0 && intent === null,
      invitations,
    };
    const inviteSuggestions: Suggestion[] = invitations.map((i) => ({
      key: `invitation:${i.id}`,
      message: `You’ve been invited to join ${i.organization}. Accept the invitation to get started.`,
      prompt: 'How do I accept my invitation?',
    }));

    if (!scope.orgId) {
      if (memberships) {
        return {
          ...base,
          guide: null,
          next: null,
          suggestions: inviteSuggestions,
        };
      }
      const steps =
        intent === 'explore'
          ? null
          : intent === 'join'
            ? EMPLOYEE_STEPS.map((s) => ({ ...s, done: false }))
            : OWNER_STEPS.map((s) => ({ ...s, done: false }));
      const kind: 'owner' | 'employee' =
        intent === 'join' ? 'employee' : 'owner';
      return {
        ...base,
        guide: steps ? { kind, steps } : null,
        next: steps?.find((s) => !s.done) ?? null,
        suggestions: [
          ...inviteSuggestions,
          ...(intent !== 'join' && intent !== 'explore' && !invitations.length
            ? [
                {
                  key: 'create_organization',
                  message:
                    'Let’s finish setting up: I can create your organization with you.',
                  prompt: 'Help me create my organization.',
                },
              ]
            : []),
        ],
      };
    }

    const orgId = scope.orgId;
    const locationId = scope.locationId ?? null;
    const access = await this.conversations.resolveAccess(
      userId,
      orgId,
      locationId,
    );
    const orgRole = access.orgRole!;
    const admin = isOrgAdmin(orgRole);
    const managed = await this.access.managedLocationIds(
      orgId,
      userId,
      orgRole,
    );
    const inScope = locationId
      ? managed.filter((id) => id === locationId)
      : managed;

    const steps = admin
      ? await this.ownerSteps(orgId)
      : await this.employeeSteps(userId, orgId, !!user?.availabilitySetAt);
    const suggestions = [
      ...inviteSuggestions,
      ...(await this.managerSuggestions(orgId, inScope, admin, locationId)),
      ...(await this.staffSuggestions(
        userId,
        orgId,
        locationId,
        !!user?.availabilitySetAt,
      )),
    ];
    return {
      ...base,
      guide: {
        kind: admin ? ('owner' as const) : ('employee' as const),
        steps,
      },
      next: steps.find((s) => !s.done) ?? null,
      suggestions,
    };
  }

  /** Pending, unexpired invitations to this address, one per invite (locations grouped). */
  private async invitations(email: string) {
    const rows = await this.prisma.memberRequest.findMany({
      where: {
        email: email.toLowerCase(),
        status: 'pending',
        expiresAt: { gt: new Date() },
      },
      select: {
        id: true,
        token: true,
        role: true,
        expiresAt: true,
        org: { select: { name: true } },
        location: { select: { name: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    const byToken = new Map<
      string,
      (typeof rows)[number] & { locations: string[] }
    >();
    for (const r of rows) {
      const seen = byToken.get(r.token);
      if (seen) seen.locations.push(r.location.name);
      else byToken.set(r.token, { ...r, locations: [r.location.name] });
    }
    // The token is what the existing invite page accepts. It's returned only
    // to the signed-in, verified owner of the address it was sent to.
    return [...byToken.values()].map((r) => ({
      id: r.id,
      token: r.token,
      organization: r.org.name,
      locations: r.locations,
      role: r.role ?? 'staff',
      expiresAt: r.expiresAt,
    }));
  }

  private async ownerSteps(orgId: string): Promise<GuideStep[]> {
    const [
      locations,
      withoutHours,
      positions,
      members,
      invites,
      shifts,
      published,
    ] = await Promise.all([
      this.prisma.location.count({ where: { orgId } }),
      this.prisma.location.count({ where: { orgId, hours: { none: {} } } }),
      this.prisma.position.count({ where: { orgId } }),
      this.prisma.orgMember.count({ where: { orgId } }),
      this.prisma.memberRequest.count({ where: { orgId } }),
      this.prisma.shift.count({ where: { orgId } }),
      this.prisma.shift.count({ where: { orgId, status: 'published' } }),
    ]);
    const done: Record<string, boolean> = {
      create_organization: true,
      create_location: locations > 0,
      opening_hours: locations > 0 && withoutHours === 0,
      positions: positions > 0,
      invite: members > 1 || invites > 0,
      schedule: shifts > 0,
      publish: published > 0,
    };
    return OWNER_STEPS.map((s) => ({ ...s, done: done[s.key] }));
  }

  private async employeeSteps(
    userId: string,
    orgId: string,
    availabilitySet: boolean,
  ): Promise<GuideStep[]> {
    const [shifts, requests, devices, user] = await Promise.all([
      this.prisma.shift.count({
        where: { orgId, userId, status: 'published' },
      }),
      this.prisma.shiftRequest.count({
        where: {
          orgId,
          OR: [{ requesterId: userId }, { targetUserId: userId }],
        },
      }),
      this.prisma.pushDevice.count({ where: { userId } }),
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { mutedPushCategories: true },
      }),
    ]);
    const done: Record<string, boolean> = {
      join: true,
      view_schedule: shifts > 0,
      availability: availabilitySet,
      requests: requests > 0,
      notifications: devices > 0 || !!user?.mutedPushCategories.length,
    };
    return EMPLOYEE_STEPS.map((s) => ({ ...s, done: done[s.key] }));
  }

  private async managerSuggestions(
    orgId: string,
    locationIds: string[],
    admin: boolean,
    scopeLocationId: string | null,
  ): Promise<Suggestion[]> {
    if (!locationIds.length) return [];
    const now = new Date();
    const horizon = new Date(now.getTime() + LOOKAHEAD_DAYS * 86_400_000);
    const upcoming = {
      orgId,
      locationId: { in: locationIds },
      status: { not: 'cancelled' },
      endsAt: { gt: now },
      startsAt: { lt: horizon },
    };
    const [noHours, open, drafts, pending, members, invites] =
      await Promise.all([
        this.prisma.location.findMany({
          where: { orgId, id: { in: locationIds }, hours: { none: {} } },
          select: { name: true },
          take: 3,
        }),
        this.prisma.shift.count({ where: { ...upcoming, userId: null } }),
        this.prisma.shift.count({ where: { ...upcoming, status: 'draft' } }),
        this.prisma.shiftRequest.count({
          where: { orgId, locationId: { in: locationIds }, status: 'pending' },
        }),
        admin
          ? this.prisma.orgMember.count({ where: { orgId } })
          : Promise.resolve(2),
        admin
          ? this.prisma.memberRequest.count({ where: { orgId } })
          : Promise.resolve(1),
      ]);

    const out: Suggestion[] = [];
    if (pending) {
      out.push({
        key: `pending_requests:${pending}`,
        message: `${plural(pending, 'request')} ${pending === 1 ? 'is' : 'are'} waiting for a manager’s answer.`,
        prompt: 'Which shift requests are waiting for my approval?',
      });
    }
    if (noHours.length) {
      out.push({
        key: `missing_hours:${noHours.length}`,
        message: `${noHours.map((l) => l.name).join(', ')} ${noHours.length === 1 ? 'has' : 'have'} no opening hours yet, so coverage gaps can’t be measured.`,
        prompt: scopeLocationId
          ? 'Help me set this location’s opening hours.'
          : 'Which locations still need opening hours?',
      });
    }
    if (admin && members <= 1 && invites === 0) {
      out.push({
        key: 'no_invites',
        message:
          'You haven’t invited anyone yet. I can send invitations for you.',
        prompt: 'Help me invite my team.',
      });
    }
    if (open) {
      out.push({
        key: `open_shifts:${open}`,
        message: `${plural(open, 'shift')} in the next two weeks ${open === 1 ? 'has' : 'have'} nobody assigned.`,
        prompt:
          'Which upcoming shifts are still open, and who could cover them?',
      });
    }
    if (drafts) {
      out.push({
        key: `unpublished_drafts:${drafts}`,
        message: `${plural(drafts, 'draft shift')} ${drafts === 1 ? 'isn’t' : 'aren’t'} published yet, so staff can’t see ${drafts === 1 ? 'it' : 'them'}.`,
        prompt: 'Which draft shifts haven’t been published yet?',
      });
    }
    if (scopeLocationId && !noHours.length) {
      const gaps = await this.gapsThisWeek(orgId, scopeLocationId);
      if (gaps) {
        out.push({
          key: `coverage_gaps:${gaps.count}:${gaps.firstKey}`,
          message:
            gaps.count === 1
              ? `There’s a coverage gap ${gaps.firstDay}.`
              : `There are ${gaps.count} coverage gaps in the next 7 days, the first ${gaps.firstDay}.`,
          prompt: 'Where are the coverage gaps in the next week?',
        });
      }
    }
    return out;
  }

  private async staffSuggestions(
    userId: string,
    orgId: string,
    locationId: string | null,
    availabilitySet: boolean,
  ): Promise<Suggestion[]> {
    const now = new Date();
    const where = locationId ? { locationId } : {};
    const [toAnswer, swaps, next, approved] = await Promise.all([
      this.prisma.shift.count({
        where: {
          orgId,
          userId,
          status: 'published',
          responseStatus: 'pending',
          startsAt: { gt: now },
          ...where,
        },
      }),
      this.prisma.shiftRequest.count({
        where: {
          orgId,
          targetUserId: userId,
          status: 'awaiting_coworker',
          ...where,
        },
      }),
      this.prisma.shift.findFirst({
        where: {
          orgId,
          userId,
          status: 'published',
          startsAt: { gt: now, lt: new Date(now.getTime() + 2 * 86_400_000) },
          ...where,
        },
        orderBy: { startsAt: 'asc' },
        select: {
          id: true,
          startsAt: true,
          endsAt: true,
          location: { select: { timezone: true } },
        },
      }),
      this.prisma.shiftRequest.findFirst({
        where: {
          orgId,
          requesterId: userId,
          status: 'approved',
          decidedAt: { gt: new Date(now.getTime() - 3 * 86_400_000) },
          ...where,
        },
        orderBy: { decidedAt: 'desc' },
        select: { id: true, type: true },
      }),
    ]);
    const out: Suggestion[] = [];
    if (toAnswer) {
      out.push({
        key: `shifts_to_answer:${toAnswer}`,
        message: `${plural(toAnswer, 'shift')} outside your availability ${toAnswer === 1 ? 'needs' : 'need'} your answer.`,
        prompt: 'Which of my shifts do I need to accept or decline?',
      });
    }
    if (swaps) {
      out.push({
        key: `swaps_to_answer:${swaps}`,
        message: `${plural(swaps, 'coworker')} asked to swap shifts with you.`,
        prompt: 'Which swap requests are waiting for my answer?',
      });
    }
    if (approved) {
      const what =
        approved.type === 'swap'
          ? 'shift swap'
          : approved.type === 'time_change'
            ? 'time change'
            : 'time off';
      out.push({
        key: `request_approved:${approved.id}`,
        message: `Your ${what} request was approved.`,
        prompt: 'What changed on my schedule after my request was approved?',
      });
    }
    if (next) {
      const tz = next.location.timezone || 'UTC';
      if (dateKeyIn(next.startsAt, tz) === addDays(dateKeyIn(now, tz), 1)) {
        out.push({
          key: `shift_tomorrow:${next.id}`,
          message: `You have a shift tomorrow, ${describeShiftTime(next.startsAt, next.endsAt, tz).time}.`,
          prompt: 'When do I work tomorrow?',
        });
      }
    }
    if (!availabilitySet) {
      out.push({
        key: 'availability_unset',
        message:
          'You haven’t set your availability yet, so managers can schedule you any time.',
        prompt: 'Help me set my weekly availability.',
      });
    }
    return out;
  }

  /** Coverage gaps in the next seven days at one location (from now). */
  private async gapsThisWeek(orgId: string, locationId: string) {
    const location = await this.prisma.location.findFirst({
      where: { id: locationId, orgId },
      select: {
        timezone: true,
        hours: {
          select: { weekday: true, startMinute: true, endMinute: true },
        },
      },
    });
    if (!location?.hours.length) return null;
    const tz = location.timezone || 'UTC';
    const from = dateKeyIn(new Date(), tz);
    const to = addDays(from, 6);
    const shifts = await this.prisma.shift.findMany({
      where: {
        orgId,
        locationId,
        status: 'published',
        startsAt: { lt: new Date(Date.now() + 9 * 86_400_000) },
        endsAt: { gt: new Date() },
      },
      select: {
        startsAt: true,
        endsAt: true,
        status: true,
        userId: true,
        noShowAt: true,
      },
    });
    const gaps = coverageGaps(location.hours, shifts, {
      from,
      to,
      tz,
      notBefore: new Date(),
    });
    if (!gaps.length) return null;
    const firstKey = dateKeyIn(gaps[0].start, tz);
    const firstDay =
      firstKey === from
        ? 'today'
        : firstKey === addDays(from, 1)
          ? 'tomorrow'
          : `on ${new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'long' }).format(gaps[0].start)}`;
    return { count: gaps.length, firstDay, firstKey };
  }
}

const OWNER_STEPS: Omit<GuideStep, 'done'>[] = [
  {
    key: 'create_organization',
    title: 'Create your organization',
    prompt: 'Help me create my organization.',
  },
  {
    key: 'create_location',
    title: 'Add a location',
    prompt: 'Help me add a location.',
  },
  {
    key: 'opening_hours',
    title: 'Set opening hours',
    prompt: 'Help me set opening hours for my locations.',
  },
  {
    key: 'positions',
    title: 'Create positions',
    prompt: 'Help me set up job positions.',
  },
  {
    key: 'invite',
    title: 'Invite your team',
    prompt: 'Help me invite my team.',
  },
  {
    key: 'schedule',
    title: 'Create a schedule',
    prompt: 'Help me create shifts for next week.',
  },
  {
    key: 'publish',
    title: 'Publish the schedule',
    prompt: 'Help me publish the schedule.',
  },
];

const EMPLOYEE_STEPS: Omit<GuideStep, 'done'>[] = [
  {
    key: 'join',
    title: 'Join your organization',
    prompt: 'What can I do in NexShift?',
  },
  {
    key: 'view_schedule',
    title: 'See your schedule',
    prompt: 'When do I work this week?',
  },
  {
    key: 'availability',
    title: 'Set your availability',
    prompt: 'Help me set my weekly availability.',
  },
  {
    key: 'requests',
    title: 'Learn about shift requests',
    prompt: 'How do time off, swap and time change requests work?',
  },
  {
    key: 'notifications',
    title: 'Choose your notifications',
    prompt: 'What notifications can I get?',
  },
];
