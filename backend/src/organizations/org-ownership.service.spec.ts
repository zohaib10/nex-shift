import {
  BadRequestException,
  ForbiddenException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service';
import { tokenSignedIn } from '../test-utils/tokens';

const FRESH = tokenSignedIn(60);
import type { OrgAccessService } from './org-access.service';
import { OrgOwnershipService } from './org-ownership.service';
import { fakeTransactions } from '../test-utils/transactions';

interface Options {
  actorRole?: string;
  target?: { id: string; role: string } | null;
  targetUser?: { deletedAt: Date | null; emailVerified: boolean } | null;
}

function setup({
  actorRole = 'owner',
  target = { id: 'm2', role: 'admin' },
  targetUser = { deletedAt: null, emailVerified: true },
}: Options = {}) {
  const db = {
    $queryRaw: jest.fn(),
    $transaction: jest.fn(),
    orgMember: {
      findUnique: jest.fn(
        ({ where }: { where: { orgId_userId: { userId: string } } }) =>
          Promise.resolve(
            where.orgId_userId.userId === 'owner1'
              ? { id: 'm1', role: actorRole }
              : target,
          ),
      ),
      update: jest.fn(),
      count: jest.fn().mockResolvedValue(4),
    },
    organization: {
      update: jest.fn(),
      delete: jest.fn(),
      findUnique: jest.fn().mockResolvedValue({ name: 'North Clinic' }),
    },
    user: { findUnique: jest.fn().mockResolvedValue(targetUser) },
  };
  // Both forms: a callback (interactive) or an array of queries (batch).
  db.$transaction.mockImplementation(
    (arg: ((tx: typeof db) => unknown) | Promise<unknown>[]) =>
      Array.isArray(arg) ? Promise.all(arg) : arg(db),
  );
  const access = { getOrgRole: jest.fn().mockResolvedValue(actorRole) };
  const service = new OrgOwnershipService(
    db as unknown as PrismaService,
    access as unknown as OrgAccessService,
    fakeTransactions(),
  );
  return { service, db };
}

describe('OrgOwnershipService', () => {
  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
  });
  afterEach(() => jest.restoreAllMocks());

  describe('transfer', () => {
    it('makes the admin the owner and the old owner an admin', async () => {
      const { service, db } = setup();
      await expect(
        service.transferOwnership('o1', 'owner1', 'admin2', FRESH),
      ).resolves.toEqual({ success: true });
      expect(db.organization.update).toHaveBeenCalledWith({
        where: { id: 'o1' },
        data: { ownerId: 'admin2' },
      });
      expect(db.orgMember.update).toHaveBeenCalledWith({
        where: { id: 'm2' },
        data: { role: 'owner' },
      });
      expect(db.orgMember.update).toHaveBeenCalledWith({
        where: { id: 'm1' },
        data: { role: 'admin' },
      });
      expect(db.$queryRaw).toHaveBeenCalledTimes(2); // org and new-owner row locks
    });

    it('only the owner can transfer', async () => {
      const { service } = setup({ actorRole: 'admin' });
      await expect(
        service.transferOwnership('o1', 'owner1', 'admin2', FRESH),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('only to an admin', async () => {
      const { service, db } = setup({ target: { id: 'm2', role: 'member' } });
      await expect(
        service.transferOwnership('o1', 'owner1', 'x', FRESH),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(db.organization.update).not.toHaveBeenCalled();
    });

    it('only to someone in the organization', async () => {
      const { service } = setup({ target: null });
      await expect(
        service.transferOwnership('o1', 'owner1', 'x', FRESH),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('not to a deleted or unverified account', async () => {
      const { service } = setup({
        targetUser: { deletedAt: new Date(), emailVerified: true },
      });
      await expect(
        service.transferOwnership('o1', 'owner1', 'x', FRESH),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('not to yourself', async () => {
      const { service } = setup();
      await expect(
        service.transferOwnership('o1', 'owner1', 'owner1', FRESH),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('transfer needs a recent sign-in', () => {
    const b64 = (o: object) =>
      Buffer.from(JSON.stringify(o)).toString('base64url');

    it('accepts a sign-in within ten minutes', async () => {
      const { service, db } = setup();
      await service.transferOwnership(
        'o1',
        'owner1',
        'admin2',
        tokenSignedIn(9 * 60),
      );
      expect(db.organization.update).toHaveBeenCalled();
    });

    it('refuses an expired sign-in with 403 REAUTH_REQUIRED, changing nothing', async () => {
      const { service, db } = setup();
      const err = await service
        .transferOwnership('o1', 'owner1', 'admin2', tokenSignedIn(11 * 60))
        .catch((e: unknown) => e);
      expect(err).toBeInstanceOf(ForbiddenException);
      expect((err as ForbiddenException).getResponse()).toMatchObject({
        code: 'REAUTH_REQUIRED',
      });
      expect(db.$transaction).not.toHaveBeenCalled();
      expect(db.organization.update).not.toHaveBeenCalled();
    });

    it('refuses a token with no sign-in time (missing amr)', async () => {
      const { service, db } = setup();
      const noAmr = `${b64({ alg: 'HS256' })}.${b64({ sub: 'x' })}.sig`;
      await expect(
        service.transferOwnership('o1', 'owner1', 'admin2', noAmr),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(db.$transaction).not.toHaveBeenCalled();
    });

    it('refuses a malformed or empty token', async () => {
      const { service, db } = setup();
      await expect(
        service.transferOwnership('o1', 'owner1', 'admin2', ''),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(db.$transaction).not.toHaveBeenCalled();
    });

    it('checks ownership before the sign-in, so non-owners learn nothing more', async () => {
      const { service } = setup({ actorRole: 'admin' });
      const err = await service
        .transferOwnership('o1', 'owner1', 'admin2', tokenSignedIn(3600))
        .catch((e: unknown) => e);
      expect((err as ForbiddenException).getResponse()).not.toMatchObject({
        code: 'REAUTH_REQUIRED',
      });
    });
  });

  describe('delete organization', () => {
    it('deletes with the exact name and a recent sign-in', async () => {
      const { service, db } = setup();
      await service.deleteOrganization(
        'o1',
        'owner1',
        'North Clinic',
        tokenSignedIn(30),
      );
      expect(db.organization.delete).toHaveBeenCalledWith({
        where: { id: 'o1' },
      });
    });

    it('refuses the wrong name', async () => {
      const { service, db } = setup();
      await expect(
        service.deleteOrganization('o1', 'owner1', 'north', tokenSignedIn(30)),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(db.organization.delete).not.toHaveBeenCalled();
    });

    it('refuses a stale sign-in', async () => {
      const { service, db } = setup();
      await expect(
        service.deleteOrganization(
          'o1',
          'owner1',
          'North Clinic',
          tokenSignedIn(3600),
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(db.organization.delete).not.toHaveBeenCalled();
    });

    it('refuses admins', async () => {
      const { service } = setup({ actorRole: 'admin' });
      await expect(
        service.deleteOrganization(
          'o1',
          'owner1',
          'North Clinic',
          tokenSignedIn(30),
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });
  });
});
