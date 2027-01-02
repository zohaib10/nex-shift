import { ForbiddenException } from '@nestjs/common';
import type { ToolSet } from 'ai';
import type { z } from 'zod';
import { ProposalBox } from './actions/action';
import { AiToolsService } from './ai-tools.service';
import type { AiToolContext } from './tools/tool-context';

const shift = (over: Record<string, unknown> = {}) => ({
  id: 's1',
  locationId: 'loc1',
  userId: 'me',
  positionId: null,
  startsAt: new Date('2026-12-28T14:00:00Z'),
  endsAt: new Date('2026-12-28T22:00:00Z'),
  notes: null,
  status: 'published',
  cancelledAt: null,
  noShowAt: null,
  responseStatus: null,
  respondedAt: null,
  declinedBy: null,
  user: { id: 'me', firstName: 'Sam', lastName: 'Lee' },
  position: { id: 'p1', name: 'RN', color: '#000' },
  requests: [],
  swapRequests: [],
  ...over,
});

function setup() {
  const deps = {
    prisma: {
      location: {
        findMany: jest
          .fn()
          .mockResolvedValue([
            { id: 'loc1', name: 'Main', timezone: 'America/New_York' },
          ]),
      },
    },
    access: {
      assertCanManageLocation: jest.fn().mockResolvedValue(undefined),
      assertOrgAdmin: jest.fn().mockResolvedValue('admin'),
      getOrgRole: jest.fn().mockResolvedValue('member'),
      managedLocationIds: jest.fn().mockResolvedValue([]),
    },
    organizations: { getUserOrgs: jest.fn().mockResolvedValue([]) },
    shifts: {
      list: jest.fn().mockResolvedValue([]),
      roster: jest.fn().mockResolvedValue([]),
    },
    requests: {
      list: jest.fn().mockResolvedValue([]),
      swapOptions: jest.fn().mockResolvedValue([]),
    },
    availability: {
      getMine: jest.fn(),
      forLocation: jest.fn().mockResolvedValue([]),
    },
    members: { listMembers: jest.fn().mockResolvedValue([]) },
    positions: { list: jest.fn().mockResolvedValue([]) },
    locations: { addLocation: jest.fn(), setHours: jest.fn() },
    invites: { inviteMember: jest.fn() },
    analytics: {
      overview: jest.fn(),
      scheduling: jest.fn(),
      team: jest.fn(),
      requests: jest.fn(),
    },
  };
  const service = new AiToolsService(
    ...(Object.values(deps) as unknown as ConstructorParameters<
      typeof AiToolsService
    >),
  );
  return { deps, service };
}

const ctx = (over: Partial<AiToolContext> = {}): AiToolContext => ({
  userId: 'me',
  orgId: 'org1',
  locationId: 'loc1',
  orgRole: 'member',
  accessRole: 'staff',
  timezone: 'America/New_York',
  ...over,
});

const run = (
  tools: ToolSet,
  name: string,
  input: object = {},
): Promise<unknown> => {
  // A change goes through propose_change, like the model sends it.
  const tool = tools[name] ?? tools.propose_change;
  const args = tools[name] ? input : { change: name, details: input };
  return Promise.resolve(
    tool.execute!(args, { toolCallId: 't', messages: [] } as never) as unknown,
  );
};

/** The changes propose_change offers. */
const changes = (tools: ToolSet) =>
  (
    tools.propose_change?.inputSchema as
      z.ZodObject<{ change: z.ZodEnum }> | undefined
  )?.shape.change.options ?? [];

const MANAGER_TOOLS = [
  'get_location_schedule',
  'list_location_team',
  'get_team_availability',
];

describe('AiToolsService', () => {
  it('offers staff only their own data', () => {
    const tools = Object.keys(setup().service.forContext(ctx()));
    expect(tools).toEqual(
      expect.arrayContaining([
        'get_my_shifts',
        'get_my_availability',
        'list_shift_requests',
        'get_organization_info',
      ]),
    );
    for (const t of [...MANAGER_TOOLS, 'list_org_members']) {
      expect(tools).not.toContain(t);
    }
  });

  it('adds location tools for managers and organization tools for admins', () => {
    const { service } = setup();
    const manager = Object.keys(
      service.forContext(ctx({ accessRole: 'manager' })),
    );
    expect(manager).toEqual(expect.arrayContaining(MANAGER_TOOLS));
    expect(manager).not.toContain('list_org_members');

    const adminOrgWide = Object.keys(
      service.forContext(
        ctx({ orgRole: 'admin', accessRole: 'admin', locationId: null }),
      ),
    );
    expect(adminOrgWide).toContain('list_org_members');
    // Location tools need a location in the conversation's scope.
    for (const t of MANAGER_TOOLS) {
      expect(adminOrgWide).not.toContain(t);
    }
  });

  it('checks access again when a manager tool runs', async () => {
    const { deps, service } = setup();
    deps.access.assertCanManageLocation.mockRejectedValue(
      new ForbiddenException('Only managers of this location can do this'),
    );
    const tools = service.forContext(ctx({ accessRole: 'manager' }));
    await expect(run(tools, 'get_location_schedule')).resolves.toEqual({
      error: 'Only managers of this location can do this',
    });
    expect(deps.access.assertCanManageLocation).toHaveBeenCalledWith(
      'org1',
      'loc1',
      'me',
    );
    expect(deps.shifts.list).not.toHaveBeenCalled();
  });

  it('acts as the verified user whatever the model sends', async () => {
    const { deps, service } = setup();
    deps.shifts.list.mockResolvedValue([
      shift(),
      shift({ id: 's2', userId: 'someone-else' }),
      shift({ id: 's3', status: 'draft' }),
    ]);
    const tools = service.forContext(ctx());
    const out = (await run(tools, 'get_my_shifts', {
      from: '2026-12-28',
      to: '2026-12-28',
      userId: 'someone-else',
      orgId: 'other-org',
    })) as { items: { shiftId: string; time: string }[] };

    expect(deps.shifts.list).toHaveBeenCalledWith(
      'org1',
      'me',
      expect.any(Object),
      'loc1',
    );
    expect(out.items.map((s) => s.shiftId)).toEqual(['s1']);
    // In the location's time, not UTC.
    expect(out.items[0].time).toBe('9:00 AM – 5:00 PM');
  });

  it('refuses ranges longer than a month', async () => {
    const tools = setup().service.forContext(ctx());
    await expect(
      run(tools, 'get_my_shifts', { from: '2026-01-01', to: '2026-03-01' }),
    ).resolves.toEqual({
      error: expect.stringMatching(/at most 31 days/) as unknown,
    });
  });

  it('hides unexpected failures behind a generic message', async () => {
    const { deps, service } = setup();
    deps.organizations.getUserOrgs.mockRejectedValue(
      new Error('connection to 10.0.0.5 refused'),
    );
    const out = await run(service.forContext(ctx()), 'get_organization_info');
    expect(out).toEqual({
      error: 'That information couldn’t be loaded right now.',
    });
  });

  it('offers changes by access, and a change tool only proposes', async () => {
    const { deps, service } = setup();
    const staffBox = new ProposalBox();
    const staff = changes(service.forChat(ctx(), staffBox));
    expect(staff).toEqual(
      expect.arrayContaining(['request_time_off', 'add_day_off']),
    );
    expect(staff).not.toContain('create_shift');
    expect(staff).not.toContain('create_organization');

    const box = new ProposalBox();
    const tools = service.forChat(ctx({ accessRole: 'manager' }), box);
    const out = await run(tools, 'create_shift', {
      date: '2027-01-05',
      start: '09:00',
      end: '17:00',
    });
    expect(out).toMatchObject({ status: 'awaiting_confirmation' });
    expect(box.proposal).toMatchObject({
      kind: 'create_shift',
      args: {
        locationId: 'loc1',
        userId: null,
        // 9 AM in New York
        windows: [
          {
            startsAt: '2027-01-05T14:00:00.000Z',
            endsAt: '2027-01-05T22:00:00.000Z',
          },
        ],
      },
    });
    expect(deps.access.assertCanManageLocation).toHaveBeenCalledWith(
      'org1',
      'loc1',
      'me',
    );
    // Proposing writes nothing.
    expect(deps.shifts).not.toHaveProperty('create');

    // One proposal per turn.
    await expect(
      run(tools, 'create_shift', {
        date: '2027-01-06',
        start: '09:00',
        end: '17:00',
      }),
    ).resolves.toEqual({
      error: expect.stringMatching(/One change at a time/) as unknown,
    });
  });

  it('sends invalid or missing details back to the model to ask about', async () => {
    const { deps, service } = setup();
    const box = new ProposalBox();
    const tools = service.forChat(ctx({ accessRole: 'manager' }), box);
    const out = (await run(tools, 'create_shift', { date: 'tomorrow' })) as {
      error: string;
    };
    expect(out.error).toMatch(
      /Details for create_shift are incomplete or invalid: date: .*start: .*Expected: date or dates: \[days\], start, end/,
    );
    expect(box.proposal).toBeNull();
    expect(deps.access.assertCanManageLocation).not.toHaveBeenCalled();
    // A change this person isn't offered isn't in the enum at all.
    expect(changes(service.forChat(ctx(), new ProposalBox()))).not.toContain(
      'create_shift',
    );
  });

  it('only offers creating an organization outside one', () => {
    const { service } = setup();
    const noneTools = service.forChat(
      {
        ...ctx(),
        orgId: null,
        locationId: null,
        orgRole: null,
        accessRole: 'none',
        timezone: 'UTC',
      },
      new ProposalBox(),
    );
    expect(Object.keys(noneTools)).toEqual(['propose_change']);
    const none = changes(noneTools);
    expect(none).toEqual(
      expect.arrayContaining(['create_organization', 'set_my_availability']),
    );
    expect(none).not.toContain('request_time_off');
  });

  it('marks requests waiting on a manager', async () => {
    const { deps, service } = setup();
    deps.access.managedLocationIds.mockResolvedValue(['loc1']);
    const person = (id: string) => ({ id, firstName: id, lastName: '' });
    deps.requests.list.mockResolvedValue([
      {
        id: 'r1',
        locationId: 'loc1',
        type: 'time_off',
        status: 'pending',
        reason: 'x'.repeat(500),
        proposedStartsAt: null,
        proposedEndsAt: null,
        decisionNote: null,
        requester: person('ana'),
        targetUser: null,
        decidedBy: null,
        shift: shift(),
        targetShift: null,
      },
      {
        id: 'r2',
        locationId: 'loc1',
        type: 'time_off',
        status: 'approved',
        requester: person('me'),
        shift: shift(),
      },
    ]);
    const out = (await run(
      service.forContext(ctx({ accessRole: 'manager' })),
      'list_shift_requests',
      { status: 'open' },
    )) as { items: Record<string, unknown>[] };
    expect(out.items).toHaveLength(1);
    expect(out.items[0]).toMatchObject({ requestId: 'r1', awaitingYou: true });
    expect((out.items[0].reason as string).length).toBeLessThanOrEqual(201);
  });
});
