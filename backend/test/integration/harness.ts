import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { generateKeyPairSync, randomBytes } from 'crypto';
import { PrismaService } from '../../src/prisma/prisma.service';
import type { SupabaseService } from '../../src/supabase/supabase.service';
import type { EmailService } from '../../src/email/email.service';
import { AppleService } from '../../src/apple/apple.service';
import { ShiftNotificationsService } from '../../src/shifts/shift-notifications.service';
import { PushService } from '../../src/push/push.service';
import {
  ExpoPushClient,
  type ExpoPushMessage,
} from '../../src/push/expo-push-client';
import { AccountDeletionService } from '../../src/accounts/account-deletion.service';
import { OrgAccessService } from '../../src/organizations/org-access.service';
import { OrgOwnershipService } from '../../src/organizations/org-ownership.service';
import { AuthGuard } from '../../src/auth/auth.guard';
import { AuthService } from '../../src/auth/auth.service';
import { assertDisposable } from './database';
import type { KafkaService } from '../../src/kafka/kafka.service';
import { TransactionsService } from '../../src/transactions/transactions.service';

/** One Prisma client for the whole run, on the disposable database only. */
let prisma: PrismaService | null = null;
export function testPrisma(): PrismaService {
  if (!prisma) {
    const url = process.env.INTEGRATION_DATABASE_URL;
    assertDisposable(url);
    prisma = new PrismaService({ datasources: { db: { url } } });
  }
  return prisma;
}

export async function closePrisma() {
  await prisma?.$disconnect();
  prisma = null;
}

const appleKey = generateKeyPairSync('ec', { namedCurve: 'P-256' })
  .privateKey.export({ type: 'pkcs8', format: 'pem' })
  .toString();

/**
 * The real services on real Postgres. Only what leaves the building is
 * faked: Supabase Auth (deleteUser, getUser), email sending, and Apple's
 * HTTP API (stubbed on AppleClient by the tests that need it).
 */
export function makeServices() {
  const db = testPrisma();
  const getUser = jest.fn();
  const updateUserById = jest.fn().mockResolvedValue({ data: {}, error: null });
  const supabase = {
    deleteUser: jest.fn().mockResolvedValue(undefined),
    getClient: () => ({ auth: { getUser, admin: { updateUserById } } }),
  };
  const email = { send: jest.fn().mockResolvedValue(undefined) };
  const config = {
    get: (k: string) =>
      ({
        APPLE_TEAM_ID: 'TEAMTEST',
        APPLE_KEY_ID: 'KEYTEST',
        APPLE_PRIVATE_KEY: appleKey,
        APPLE_TOKEN_ENCRYPTION_KEY: randomBytes(32).toString('base64'),
      })[k],
  } as unknown as ConfigService;

  // The real push service on the real database; only Expo's HTTP API is faked.
  // Every message is accepted unless a test changes `expoSend`.
  const expoSend = jest
    .spyOn(ExpoPushClient.prototype, 'send')
    .mockImplementation((messages: ExpoPushMessage[]) =>
      Promise.resolve(
        messages.map((_, i) => ({ status: 'ok' as const, id: `ticket-${i}` })),
      ),
    );
  // The real event recording on the real database (outbox rows), with Kafka off.
  // Explicitly off, whatever .env says: no broker in tests (transactions.int-spec stubs one).
  const kafka = {
    isEnabled: () => false,
    topic: 'nexshift.events',
  } as unknown as KafkaService;
  const events = new TransactionsService(db, kafka);
  const push = new PushService(
    { get: () => undefined } as unknown as ConfigService,
    db,
    events,
  );
  const notifications = new ShiftNotificationsService(
    db,
    email as unknown as EmailService,
    push,
  );
  const apple = new AppleService(config, db);
  const deletion = new AccountDeletionService(
    db,
    supabase as unknown as SupabaseService,
    apple,
    notifications,
    events,
  );
  const access = new OrgAccessService(db);
  const ownership = new OrgOwnershipService(db, access, events);
  const guard = new AuthGuard(
    new Reflector(),
    supabase as unknown as SupabaseService,
    db,
  );
  const auth = new AuthService(
    db,
    supabase as unknown as SupabaseService,
    email as unknown as EmailService,
    events,
  );
  const openedSpy = jest.spyOn(notifications, 'openedByAccountDeletion');

  return {
    db,
    events,
    supabase,
    getUser,
    updateUserById,
    email,
    notifications,
    push,
    expoSend,
    apple,
    deletion,
    ownership,
    guard,
    auth,
    openedSpy,
  };
}

/** Wait for the fire-and-forget manager emails a deletion started. */
export async function settleNotifications(spy: jest.SpyInstance) {
  await Promise.all(spy.mock.results.map((r) => r.value as Promise<void>));
}

/** Silence Nest's logger, keeping what was logged for assertions. */
export function captureLogs() {
  const logged: unknown[] = [];
  const keep = (m: unknown) => {
    logged.push(m);
  };
  jest.spyOn(Logger.prototype, 'log').mockImplementation(keep);
  jest.spyOn(Logger.prototype, 'warn').mockImplementation(keep);
  jest.spyOn(Logger.prototype, 'error').mockImplementation(keep);
  return {
    logged,
    events: () =>
      logged
        .filter(
          (m): m is { event: string } =>
            typeof m === 'object' && m !== null && 'event' in m,
        )
        .map((m) => m.event),
  };
}
