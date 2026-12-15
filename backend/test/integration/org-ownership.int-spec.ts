import { ConflictException, ForbiddenException } from '@nestjs/common';
import type { User } from '@prisma/client';
import type { User as SupabaseUser } from '@supabase/supabase-js';
import { tokenSignedIn } from '../../src/test-utils/tokens';
import { seedClinic, snapshotExcept, type Clinic } from './fixtures';
import {
  captureLogs,
  closePrisma,
  makeServices,
  settleNotifications,
  testPrisma,
} from './harness';

const FRESH = () => tokenSignedIn(30);
const supabaseUserFor = (u: User) =>
  ({
    id: u.supabaseId,
    app_metadata: { providers: ['email'] },
    identities: [],
  }) as unknown as SupabaseUser;

describe('Organization ownership on real Postgres', () => {
  const db = testPrisma();
  let s: ReturnType<typeof makeServices>;
  let c: Clinic;

  beforeEach(async () => {
    captureLogs();
    s = makeServices();
    c = await seedClinic(db);
  });
  afterEach(() => jest.restoreAllMocks());
  afterAll(async () => closePrisma());

  describe('transfer', () => {
    it('makes the admin the owner, the old owner an admin, then lets the old owner delete their account', async () => {
      await s.ownership.transferOwnership(
        c.org.id,
        c.owner.id,
        c.admin.id,
        FRESH(),
      );

      expect(
        (await db.organization.findUniqueOrThrow({ where: { id: c.org.id } }))
          .ownerId,
      ).toBe(c.admin.id);
      const role = async (userId: string) =>
        (
          await db.orgMember.findUniqueOrThrow({
            where: { orgId_userId: { orgId: c.org.id, userId } },
          })
        ).role;
      expect(await role(c.admin.id)).toBe('owner');
      expect(await role(c.owner.id)).toBe('admin');
      expect(
        await db.orgMember.count({ where: { orgId: c.org.id, role: 'owner' } }),
      ).toBe(1);

      const result = await s.deletion.deleteAccount(
        c.owner,
        supabaseUserFor(c.owner),
        FRESH(),
        'DELETE',
      );
      await settleNotifications(s.openedSpy);
      expect(result.status).toBe('completed');
      expect(
        await db.organization.findUnique({ where: { id: c.org.id } }),
      ).not.toBeNull();
      expect(await db.location.count({ where: { orgId: c.org.id } })).toBe(2);
    });

    it('refuses a stale sign-in and changes nothing', async () => {
      await expect(
        s.ownership.transferOwnership(
          c.org.id,
          c.owner.id,
          c.admin.id,
          tokenSignedIn(3600),
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(
        (await db.organization.findUniqueOrThrow({ where: { id: c.org.id } }))
          .ownerId,
      ).toBe(c.owner.id);
    });

    it('refuses a non-admin target', async () => {
      await expect(
        s.ownership.transferOwnership(
          c.org.id,
          c.owner.id,
          c.staff.id,
          FRESH(),
        ),
      ).rejects.toThrow('ownership can only go to an admin');
    });
  });

  describe('delete organization', () => {
    it('cascades through everything in the org and nothing else', async () => {
      const otherOrgBefore = {
        org: await db.organization.findUniqueOrThrow({
          where: { id: c.otherOrg.id },
        }),
        locations: await db.location.findMany({
          where: { orgId: c.otherOrg.id },
        }),
        members: await db.orgMember.findMany({
          where: { orgId: c.otherOrg.id },
        }),
        locationMembers: await db.locationMember.findMany({
          where: { locationId: c.otherLoc.id },
        }),
        shifts: await db.shift.findMany({ where: { orgId: c.otherOrg.id } }),
      };
      const usersBefore = await db.user.findMany({
        where: { lastName: c.tag },
        orderBy: { id: 'asc' },
      });

      await s.ownership.deleteOrganization(
        c.org.id,
        c.owner.id,
        c.org.name,
        FRESH(),
      );

      const org = { orgId: c.org.id };
      const locs = { locationId: { in: [c.loc1.id, c.loc2.id] } };
      expect(await db.organization.count({ where: { id: c.org.id } })).toBe(0);
      expect(await db.location.count({ where: org })).toBe(0);
      expect(await db.locationHours.count({ where: locs })).toBe(0);
      expect(await db.orgMember.count({ where: org })).toBe(0);
      expect(await db.locationMember.count({ where: locs })).toBe(0);
      expect(await db.position.count({ where: org })).toBe(0);
      expect(
        await db.memberPosition.count({ where: { positionId: c.rn.id } }),
      ).toBe(0);
      expect(await db.shift.count({ where: org })).toBe(0);
      expect(await db.shiftRequest.count({ where: org })).toBe(0);
      expect(await db.memberRequest.count({ where: org })).toBe(0);

      // People keep their accounts and personal data.
      expect(
        await db.user.findMany({
          where: { lastName: c.tag },
          orderBy: { id: 'asc' },
        }),
      ).toEqual(usersBefore);
      expect(
        await db.availabilityWindow.count({ where: { userId: c.staff.id } }),
      ).toBe(1);
      // The other organization is untouched.
      expect({
        org: await db.organization.findUniqueOrThrow({
          where: { id: c.otherOrg.id },
        }),
        locations: await db.location.findMany({
          where: { orgId: c.otherOrg.id },
        }),
        members: await db.orgMember.findMany({
          where: { orgId: c.otherOrg.id },
        }),
        locationMembers: await db.locationMember.findMany({
          where: { locationId: c.otherLoc.id },
        }),
        shifts: await db.shift.findMany({ where: { orgId: c.otherOrg.id } }),
      }).toEqual(otherOrgBefore);

      // With nothing left to own, the owner can delete their account.
      const result = await s.deletion.deleteAccount(
        c.owner,
        supabaseUserFor(c.owner),
        FRESH(),
        'DELETE',
      );
      await settleNotifications(s.openedSpy);
      expect(result.status).toBe('completed');
    });

    it('refuses the wrong name or a stale sign-in, deleting nothing', async () => {
      const before = await snapshotExcept(
        db,
        '00000000-0000-0000-0000-000000000000',
      );
      await expect(
        s.ownership.deleteOrganization(
          c.org.id,
          c.owner.id,
          'north clinic',
          FRESH(),
        ),
      ).rejects.toThrow();
      await expect(
        s.ownership.deleteOrganization(
          c.org.id,
          c.owner.id,
          c.org.name,
          tokenSignedIn(3600),
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(
        await snapshotExcept(db, '00000000-0000-0000-0000-000000000000'),
      ).toEqual(before);
    });
  });

  describe('concurrency: an admin deletes their account while the owner hands them the org', () => {
    it('never leaves an organization owned by a deleted account (20 races)', async () => {
      const outcomes = { transferWon: 0, deletionWon: 0 };
      for (let i = 0; i < 20; i++) {
        const r = i === 0 ? c : await seedClinic(db);
        const [transfer, deletion] = await Promise.allSettled([
          s.ownership.transferOwnership(
            r.org.id,
            r.owner.id,
            r.admin.id,
            FRESH(),
          ),
          s.deletion.deleteAccount(
            r.admin,
            supabaseUserFor(r.admin),
            FRESH(),
            'DELETE',
          ),
        ]);
        await settleNotifications(s.openedSpy);

        const org = await db.organization.findUniqueOrThrow({
          where: { id: r.org.id },
        });
        const owner = await db.user.findUniqueOrThrow({
          where: { id: org.ownerId },
        });
        const owners = await db.orgMember.findMany({
          where: { orgId: r.org.id, role: 'owner' },
        });

        // The invariant, whichever request won.
        expect(owner.deletedAt).toBeNull();
        expect(owners.map((o) => o.userId)).toEqual([org.ownerId]);

        if (transfer.status === 'fulfilled') {
          // Transfer first: the admin now owns it, so their deletion was refused.
          expect(deletion.status).toBe('rejected');
          expect((deletion as PromiseRejectedResult).reason).toBeInstanceOf(
            ConflictException,
          );
          expect(org.ownerId).toBe(r.admin.id);
          outcomes.transferWon++;
        } else {
          // Deletion first: the admin was gone before the transfer could run.
          expect(deletion.status).toBe('fulfilled');
          expect(org.ownerId).toBe(r.owner.id);
          expect(
            (await db.user.findUniqueOrThrow({ where: { id: r.admin.id } }))
              .deletedAt,
          ).toBeInstanceOf(Date);
          outcomes.deletionWon++;
        }
      }
      // Report which orderings actually happened.
      console.info(`race outcomes: ${JSON.stringify(outcomes)}`);
      expect(outcomes.transferWon + outcomes.deletionWon).toBe(20);
    });
  });
});
