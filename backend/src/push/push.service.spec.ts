import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { PrismaService } from '../prisma/prisma.service';
import { ExpoPushClient, type ExpoPushMessage } from './expo-push-client';
import { PushService } from './push.service';
import { fakeTransactions } from '../test-utils/transactions';

const token = (n: number) =>
  `ExponentPushToken[device${String(n).padStart(4, '0')}]`;

function setup(
  devices: { token: string; userId: string }[],
  env: Record<string, string> = {},
) {
  const prisma = {
    pushDevice: {
      findMany: jest.fn().mockResolvedValue(devices),
      deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
      upsert: jest.fn(),
    },
  };
  const service = new PushService(
    { get: (k: string) => env[k] } as unknown as ConfigService,
    prisma as unknown as PrismaService,
    fakeTransactions(),
  );
  return { service, prisma };
}

const MESSAGE = {
  title: 'New shift',
  body: "You're on Tue",
  url: '/schedule',
  orgId: 'o1',
};

describe('PushService', () => {
  let logged: string[];
  beforeEach(() => {
    logged = [];
    const keep = (m: unknown) => {
      logged.push(String(m));
    };
    jest.spyOn(Logger.prototype, 'log').mockImplementation(keep);
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(keep);
    jest.spyOn(Logger.prototype, 'error').mockImplementation(keep);
  });
  afterEach(() => jest.restoreAllMocks());

  it('skips muted categories and deleted accounts in the lookup', async () => {
    const { service, prisma } = setup([]);
    const send = jest.spyOn(ExpoPushClient.prototype, 'send');
    await service.send(['u1', 'u1', 'u2'], 'schedule', MESSAGE);
    expect(prisma.pushDevice.findMany).toHaveBeenCalledWith({
      where: {
        userId: { in: ['u1', 'u2'] },
        user: {
          deletedAt: null,
          NOT: { mutedPushCategories: { has: 'schedule' } },
        },
      },
      select: { token: true, userId: true },
    });
    expect(send).not.toHaveBeenCalled();
  });

  it('sends one message per device, in batches of 100, with the tap target in data', async () => {
    const devices = Array.from({ length: 250 }, (_, i) => ({
      token: token(i),
      userId: `u${i % 3}`,
    }));
    const { service } = setup(devices);
    const send = jest
      .spyOn(ExpoPushClient.prototype, 'send')
      .mockImplementation((m: ExpoPushMessage[]) =>
        Promise.resolve(
          m.map((_, i) => ({ status: 'ok' as const, id: `t${i}` })),
        ),
      );
    await service.send(['u0', 'u1', 'u2'], 'schedule', MESSAGE);
    expect(send.mock.calls.map((c) => c[0].length)).toEqual([100, 100, 50]);
    expect(send.mock.calls[0][0][0]).toEqual({
      to: token(0),
      title: 'New shift',
      body: "You're on Tue",
      data: { url: '/schedule', userId: 'u0', orgId: 'o1' },
      sound: 'default',
      channelId: 'default',
      priority: 'high',
    });
  });

  it('removes devices Expo says are no longer registered; keeps others', async () => {
    const { service, prisma } = setup([
      { token: token(1), userId: 'u1' },
      { token: token(2), userId: 'u1' },
      { token: token(3), userId: 'u1' },
    ]);
    jest.spyOn(ExpoPushClient.prototype, 'send').mockResolvedValue([
      { status: 'ok', id: 't1' },
      {
        status: 'error',
        message: 'gone',
        details: { error: 'DeviceNotRegistered' },
      },
      {
        status: 'error',
        message: 'too big',
        details: { error: 'MessageTooBig' },
      },
    ]);
    await service.send(['u1'], 'requests', MESSAGE);
    expect(prisma.pushDevice.deleteMany).toHaveBeenCalledWith({
      where: { token: { in: [token(2)] } },
    });
  });

  it('checks receipts later and removes tokens Apple / Google rejected', async () => {
    const { service, prisma } = setup([]);
    jest.spyOn(ExpoPushClient.prototype, 'receipts').mockResolvedValue({
      t1: { status: 'ok' },
      t2: {
        status: 'error',
        message: 'x',
        details: { error: 'DeviceNotRegistered' },
      },
    });
    await service.checkReceipts(
      new Map([
        ['t1', token(1)],
        ['t2', token(2)],
      ]),
    );
    expect(prisma.pushDevice.deleteMany).toHaveBeenCalledWith({
      where: { token: { in: [token(2)] } },
    });
  });

  it('never throws, and never logs a whole token', async () => {
    const { service } = setup([{ token: token(7), userId: 'u1' }]);
    jest
      .spyOn(ExpoPushClient.prototype, 'send')
      .mockRejectedValue(new Error('Expo push 503'));
    await expect(
      service.send(['u1'], 'manager', MESSAGE),
    ).resolves.toBeUndefined();
    expect(logged.join('\n')).toContain('push: failed');
    jest.spyOn(ExpoPushClient.prototype, 'send').mockResolvedValue([
      {
        status: 'error',
        message: 'x',
        details: { error: 'InvalidCredentials' },
      },
    ]);
    await service.send(['u1'], 'manager', MESSAGE);
    expect(logged.join('\n')).not.toContain(token(7));
  });

  it('PUSH_TRANSPORT=log reaches no phones', async () => {
    const { service } = setup([{ token: token(1), userId: 'u1' }], {
      PUSH_TRANSPORT: 'log',
    });
    const send = jest.spyOn(ExpoPushClient.prototype, 'send');
    await service.send(['u1'], 'schedule', MESSAGE);
    expect(send).not.toHaveBeenCalled();
    expect(logged.join('\n')).toContain('log only');
  });

  it('registering moves a token to whoever signs in on that phone', async () => {
    const { service, prisma } = setup([]);
    await service.register('u2', token(1), 'ios');
    expect(prisma.pushDevice.upsert).toHaveBeenCalledWith({
      where: { token: token(1) },
      create: { userId: 'u2', token: token(1), platform: 'ios' },
      update: {
        userId: 'u2',
        platform: 'ios',
        lastSeenAt: expect.any(Date) as Date,
      },
    });
  });

  it("unregistering only removes the caller's own device", async () => {
    const { service, prisma } = setup([]);
    await service.unregister('u1', token(1));
    expect(prisma.pushDevice.deleteMany).toHaveBeenCalledWith({
      where: { token: token(1), userId: 'u1' },
    });
  });

  it("signing out everywhere removes all of the caller's devices, and only theirs", async () => {
    const { service, prisma } = setup([]);
    await service.unregisterAll('u1');
    expect(prisma.pushDevice.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'u1' },
    });
  });
});
