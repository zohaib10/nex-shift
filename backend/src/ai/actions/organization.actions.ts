import { BadRequestException } from '@nestjs/common';
import { z } from 'zod';
import { ORG_TYPES } from '../../positions/default-positions';
import { atLeast } from '../ai-access';
import { weeklyHours } from '../tools/tool-context';
import { defineAction, type ActionContext } from './action';
import {
  clockInput,
  minuteOf,
  orgMember,
  pickOne,
  position,
  requireLocation,
  requireOrg,
  visibleLocations,
  weekdayInput,
  WEEKDAY_NAMES,
} from './resolve';
import { managesHere } from './schedule.actions';

const isAdmin = (ctx: ActionContext) =>
  !!ctx.orgId && atLeast(ctx.accessRole, 'admin');

const address = {
  address: z.string().min(1).max(200).describe('Street address'),
  city: z.string().min(1).max(100),
  state: z
    .string()
    .regex(/^[A-Za-z]{2}$/)
    .describe('2-letter US state code'),
  zip: z
    .string()
    .regex(/^\d{5}$/)
    .describe('5-digit US ZIP code'),
};

const where = (a: {
  address: string;
  city: string;
  state: string;
  zip: string;
}) => `${a.address}, ${a.city}, ${a.state.toUpperCase()} ${a.zip}`;

const windowsArg = z.array(
  z.object({
    weekday: z.number().int().min(0).max(6),
    startMinute: z.number().int().min(0).max(1439),
    endMinute: z.number().int().min(1).max(1440),
  }),
);

/** Days and "HH:MM" ranges as weekly windows (0 = Monday); "00:00" as an end is midnight. */
export function toWindows(
  days: { day: (typeof WEEKDAY_NAMES)[number]; start: string; end: string }[],
) {
  return days.map((d) => {
    const startMinute = minuteOf(d.start);
    let endMinute = minuteOf(d.end);
    if (endMinute === 0) endMinute = 1440;
    if (endMinute <= startMinute) {
      throw new BadRequestException(
        `${d.day}: each time range must end after it starts, on the same day`,
      );
    }
    return { weekday: WEEKDAY_NAMES.indexOf(d.day), startMinute, endMinute };
  });
}

export const weekInput = z
  .array(
    z.object({
      day: weekdayInput,
      start: clockInput,
      end: clockInput.describe('HH:MM, same day; 00:00 means midnight'),
    }),
  )
  .max(21)
  .describe(
    'The whole week: one entry per time range (a day may have up to 3). Days left out are closed / unavailable.',
  );

type Window = { weekday: number; startMinute: number; endMinute: number };

/**
 * A change to a weekly schedule (opening hours, availability): some days
 * (`days` with new ranges, `close` to clear them), the rest kept, or the
 * whole `week`. So "closed Saturdays" needn't restate the other six days.
 */
export const weekChangeInput = (closedWord: string) =>
  z
    .object({
      days: weekInput
        .optional()
        .describe(
          'New ranges for just these days (up to 3 a day); other days stay as they are.',
        ),
      close: z
        .array(weekdayInput)
        .max(7)
        .optional()
        .describe(`Days to mark ${closedWord}; other days stay as they are.`),
      week: weekInput.optional(),
    })
    .refine((i) => !!i.week !== !!(i.days?.length || i.close?.length), {
      message: 'Give either week, or days and/or close',
    });

export const WEEK_CHANGE_USAGE = (closedWord: string) =>
  `days: [{day: Mon..Sun, start, end}] and/or close: [Sat] change only those days, the rest stay; or week: [{day, start, end}] replaces the whole week (left out = ${closedWord})`;

/** The week after the change, sorted; `current` is the saved week. */
export function applyWeekChange(
  current: Window[],
  input: z.infer<ReturnType<typeof weekChangeInput>>,
): Window[] {
  let windows: Window[];
  if (input.week) {
    windows = toWindows(input.week);
  } else {
    const changed = toWindows(input.days ?? []);
    const closing = new Set(
      (input.close ?? []).map((d) => WEEKDAY_NAMES.indexOf(d)),
    );
    if (changed.some((w) => closing.has(w.weekday))) {
      throw new BadRequestException(
        'A day can’t both get new hours and be closed',
      );
    }
    const touched = new Set([...closing, ...changed.map((w) => w.weekday)]);
    windows = [
      ...current
        .filter((w) => !touched.has(w.weekday))
        .map(({ weekday, startMinute, endMinute }) => ({
          weekday,
          startMinute,
          endMinute,
        })),
      ...changed,
    ];
  }
  return windows.sort(
    (a, b) => a.weekday - b.weekday || a.startMinute - b.startMinute,
  );
}

export const organizationActions = [
  defineAction({
    name: 'create_organization',
    description:
      'new organization + first location; they become owner. Ask for every field',
    usage:
      'name, type (industry), locationName, address, city, state (2 letters), zip (5 digits)',
    available: (ctx) => !ctx.orgId,
    input: z.object({
      name: z.string().min(1).max(100),
      type: z.enum(ORG_TYPES as [string, ...string[]]).describe('The industry'),
      locationName: z.string().min(1).max(100),
      ...address,
    }),
    args: z.object({
      name: z.string(),
      type: z.string(),
      locationName: z.string(),
      address: z.string(),
      city: z.string(),
      state: z.string(),
      zip: z.string(),
    }),
    async prepare(deps, ctx, input) {
      await deps.access.assertCanCreateOrg(ctx.userId);
      const args = {
        name: input.name.trim(),
        type: input.type,
        locationName: input.locationName.trim(),
        address: input.address.trim(),
        city: input.city.trim(),
        state: input.state.toUpperCase(),
        zip: input.zip,
      };
      return {
        args,
        summary: `Create the organization "${args.name}" (${args.type}) with its first location "${args.locationName}" at ${where(args)}. You'll be its owner.`,
      };
    },
    async execute(deps, ctx, args) {
      const org = await deps.organizations.createOrg(ctx.userId, args);
      return {
        result: {
          organizationId: org.id,
          locationId: org.locations[0]?.id ?? null,
        },
        message: `Done: "${org.name}" is created and you're its owner. Switch to it in the app to start setting it up; this conversation stays where it is.`,
      };
    },
  }),

  defineAction({
    name: 'create_location',
    description: 'add a location',
    usage: 'name, address, city, state, zip',
    available: isAdmin,
    input: z.object({ name: z.string().min(1).max(100), ...address }),
    args: z.object({
      name: z.string(),
      address: z.string(),
      city: z.string(),
      state: z.string(),
      zip: z.string(),
    }),
    async prepare(deps, ctx, input) {
      const orgId = requireOrg(ctx);
      await deps.access.assertOrgAdmin(orgId, ctx.userId);
      const args = {
        name: input.name.trim(),
        address: input.address.trim(),
        city: input.city.trim(),
        state: input.state.toUpperCase(),
        zip: input.zip,
      };
      return {
        args,
        summary: `Add the location "${args.name}" at ${where(args)}. Its timezone comes from the address.`,
      };
    },
    async execute(deps, ctx, args) {
      const orgId = requireOrg(ctx);
      await deps.access.assertOrgAdmin(orgId, ctx.userId);
      const created = await deps.locations.addLocation(orgId, args);
      return {
        result: { locationId: created.id },
        message: `Done: "${created.name}" is added. Set its opening hours so coverage gaps can be measured.`,
      };
    },
  }),

  defineAction({
    name: 'set_location_hours',
    description:
      "change this location's weekly opening hours: some days (the rest kept) or the whole week",
    usage: WEEK_CHANGE_USAGE('closed'),
    available: managesHere,
    input: weekChangeInput('closed'),
    args: z.object({ locationId: z.string(), windows: windowsArg }),
    async prepare(deps, ctx, input) {
      const { orgId, locationId } = requireLocation(ctx);
      await deps.access.assertCanManageLocation(orgId, locationId, ctx.userId);
      const current = input.week
        ? []
        : await deps.prisma.locationHours.findMany({
            where: { locationId },
            select: { weekday: true, startMinute: true, endMinute: true },
          });
      const windows = applyWeekChange(current, input);
      return {
        args: { locationId, windows },
        summary: windows.length
          ? `Set this location's opening hours to: ${weeklyHours(windows).join('; ')}. Days not listed are closed.`
          : 'Mark this location closed every day (no opening hours).',
      };
    },
    async execute(deps, ctx, args) {
      const { orgId, locationId } = requireLocation(ctx);
      if (locationId !== args.locationId) {
        throw new BadRequestException('This change is for another location');
      }
      await deps.access.assertCanManageLocation(orgId, locationId, ctx.userId);
      const updated = await deps.locations.setHours(orgId, locationId, {
        windows: args.windows,
      });
      return {
        result: { locationId, windowCount: args.windows.length },
        message: `Done: opening hours for ${updated.name} are saved.`,
      };
    },
  }),

  defineAction({
    name: 'create_position',
    description: 'add a job position (RN, CNA...)',
    usage: 'name',
    available: isAdmin,
    input: z.object({ name: z.string().min(1).max(40) }),
    args: z.object({ name: z.string().min(1).max(40) }),
    async prepare(deps, ctx, input) {
      const orgId = requireOrg(ctx);
      await deps.access.assertOrgAdmin(orgId, ctx.userId);
      const name = input.name.trim();
      const existing = await deps.positions.list(orgId);
      if (existing.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
        throw new BadRequestException(`There's already a ${name} position`);
      }
      return { args: { name }, summary: `Add the position "${name}".` };
    },
    async execute(deps, ctx, args) {
      const orgId = requireOrg(ctx);
      await deps.access.assertOrgAdmin(orgId, ctx.userId);
      const created = await deps.positions.create(orgId, args);
      return {
        result: { positionId: created.id },
        message: `Done: the position "${created.name}" is added. Admins can now give it to people.`,
      };
    },
  }),

  defineAction({
    name: 'invite_employee',
    description: 'email an invitation; managers invite staff only',
    usage:
      'email, role? (staff|manager|admin), locations? (names; default this one)',
    available: (ctx) => !!ctx.orgId && atLeast(ctx.accessRole, 'manager'),
    input: z.object({
      email: z.email(),
      role: z
        .enum(['staff', 'manager', 'admin'])
        .default('staff')
        .describe('Access role'),
      locations: z
        .array(z.string().max(100))
        .max(20)
        .optional()
        .describe('Location names; default: this conversation’s location'),
    }),
    args: z.object({
      email: z.email(),
      role: z.enum(['staff', 'manager', 'admin']),
      locationIds: z.array(z.string()).min(1),
    }),
    async prepare(deps, ctx, input) {
      requireOrg(ctx);
      const all = await visibleLocations(deps, ctx);
      const picked = input.locations?.length
        ? input.locations.map((n) =>
            pickOne(all, (l) => l.name, n, {
              noun: 'location',
              where: 'is one of yours',
            }),
          )
        : all.filter((l) => l.id === ctx.locationId);
      if (!picked.length) {
        throw new BadRequestException(
          'Ask which location (or locations) to invite them to',
        );
      }
      if (input.role !== 'staff' && !atLeast(ctx.accessRole, 'admin')) {
        throw new BadRequestException('Managers can only invite staff');
      }
      const unique = [...new Map(picked.map((l) => [l.id, l])).values()];
      const email = input.email.toLowerCase();
      return {
        args: { email, role: input.role, locationIds: unique.map((l) => l.id) },
        summary: `Email an invitation to ${email} to join as ${input.role} at ${unique.map((l) => l.name).join(', ')}.`,
      };
    },
    async execute(deps, ctx, args) {
      const orgId = requireOrg(ctx);
      await deps.invites.inviteMember(orgId, ctx.userId, args);
      return {
        result: { invited: 1, locations: args.locationIds.length },
        message: `Done: the invitation is on its way to ${args.email}.`,
      };
    },
  }),

  defineAction({
    name: 'set_member_positions',
    description: 'add/remove the job positions someone can work',
    usage: 'person, add?: [names], remove?: [names]',
    available: isAdmin,
    input: z.object({
      person: z.string().max(100),
      add: z.array(z.string().max(60)).max(20).optional(),
      remove: z.array(z.string().max(60)).max(20).optional(),
    }),
    args: z.object({
      userId: z.string(),
      positionIds: z.array(z.string()),
    }),
    async prepare(deps, ctx, input) {
      const orgId = requireOrg(ctx);
      await deps.access.assertOrgAdmin(orgId, ctx.userId);
      const member = await orgMember(deps, orgId, input.person);
      const add = await Promise.all(
        (input.add ?? []).map((n) => position(deps, orgId, n)),
      );
      const remove = await Promise.all(
        (input.remove ?? []).map((n) => position(deps, orgId, n)),
      );
      if (!add.length && !remove.length) {
        throw new BadRequestException('Say which positions to add or remove');
      }
      const ids = new Set(member.positions.map((p) => p.id));
      add.forEach((p) => ids.add(p.id));
      remove.forEach((p) => ids.delete(p.id));
      const parts = [
        add.length ? `add ${add.map((p) => p.name).join(', ')}` : '',
        remove.length ? `remove ${remove.map((p) => p.name).join(', ')}` : '',
      ].filter(Boolean);
      return {
        args: { userId: member.userId, positionIds: [...ids] },
        summary: `For ${member.name}: ${parts.join(' and ')}.`,
      };
    },
    async execute(deps, ctx, args) {
      const orgId = requireOrg(ctx);
      const updated = await deps.members.updateMember(
        orgId,
        ctx.userId,
        args.userId,
        {
          positionIds: args.positionIds,
        },
      );
      const names = updated?.positions.map((p) => p.name) ?? [];
      return {
        result: { userId: args.userId, positions: names.length },
        message: `Done: ${updated ? `${updated.firstName} ${updated.lastName}`.trim() : 'They'} can now be scheduled as ${names.length ? names.join(', ') : 'no position yet'}.`,
      };
    },
  }),

  defineAction({
    name: 'update_member_access',
    description: "change someone's access role (not job position)",
    usage:
      'person, orgRole? (admin|member), location?, locationRole? (manager|staff|remove)',
    available: isAdmin,
    input: z.object({
      person: z.string().max(100),
      orgRole: z.enum(['admin', 'member']).optional(),
      location: z.string().max(100).optional().describe('Location name'),
      locationRole: z.enum(['manager', 'staff', 'remove']).optional(),
    }),
    args: z.object({
      userId: z.string(),
      role: z.enum(['admin', 'member']).optional(),
      locations: z
        .array(
          z.object({
            locationId: z.string(),
            role: z.enum(['manager', 'staff']),
          }),
        )
        .optional(),
    }),
    async prepare(deps, ctx, input) {
      const orgId = requireOrg(ctx);
      const actorRole = await deps.access.assertOrgAdmin(orgId, ctx.userId);
      const member = await orgMember(deps, orgId, input.person);
      if (member.role === 'owner') {
        throw new BadRequestException("The owner's access can't be changed");
      }
      if (
        (input.orgRole !== undefined && input.orgRole !== member.role) ||
        member.role === 'admin'
      ) {
        if (actorRole !== 'owner') {
          throw new BadRequestException(
            'Only the owner can change admin access',
          );
        }
      }
      const parts: string[] = [];
      let locations:
        { locationId: string; role: 'manager' | 'staff' }[] | undefined;
      if (input.location || input.locationRole) {
        if (!input.location || !input.locationRole) {
          throw new BadRequestException(
            'Say both the location and their new role there',
          );
        }
        const all = await visibleLocations(deps, ctx);
        const loc = pickOne(all, (l) => l.name, input.location, {
          noun: 'location',
          where: 'is in this organization',
        });
        const current = member.locations.map((l) => ({
          locationId: l.id,
          role: l.role,
        }));
        const others = current.filter((l) => l.locationId !== loc.id);
        locations =
          input.locationRole === 'remove'
            ? others
            : [...others, { locationId: loc.id, role: input.locationRole }];
        parts.push(
          input.locationRole === 'remove'
            ? `remove them from ${loc.name}`
            : `make them ${input.locationRole} at ${loc.name}`,
        );
      }
      if (input.orgRole && input.orgRole !== member.role) {
        parts.push(
          input.orgRole === 'admin'
            ? 'make them an organization admin'
            : 'make them a regular member (no longer admin)',
        );
      }
      if (!parts.length) {
        throw new BadRequestException('That is already their access');
      }
      return {
        args: {
          userId: member.userId,
          ...(input.orgRole && input.orgRole !== member.role
            ? { role: input.orgRole }
            : {}),
          ...(locations ? { locations } : {}),
        },
        summary: `For ${member.name}: ${parts.join(' and ')}.`,
      };
    },
    async execute(deps, ctx, args) {
      const orgId = requireOrg(ctx);
      const updated = await deps.members.updateMember(
        orgId,
        ctx.userId,
        args.userId,
        {
          ...(args.role ? { role: args.role } : {}),
          ...(args.locations ? { locations: args.locations } : {}),
        },
      );
      return {
        result: { userId: args.userId },
        message: `Done: ${updated ? `${updated.firstName} ${updated.lastName}`.trim() : 'their'} access is updated.`,
      };
    },
  }),
];
