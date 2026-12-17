import { randomUUID } from 'crypto';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { assertRecentSignIn } from '../auth/recent-auth';
import { audit } from '../common/audit-log';
import { OrgAccessService } from './org-access.service';
import { normalizeOrgRole } from './roles';
import { TransactionsService } from '../transactions/transactions.service';

/**
 * Handing an organization to someone else, or deleting it. Only the owner
 * can do either. An organization always has exactly one owner, so an owner
 * must do one of these before deleting their own account.
 */
@Injectable()
export class OrgOwnershipService {
  private readonly logger = new Logger(OrgOwnershipService.name);

  constructor(
    private prisma: PrismaService,
    private access: OrgAccessService,
    private events: TransactionsService,
  ) {}

  /**
   * Make an admin the owner; the old owner becomes an admin. Ownership goes
   * only to an admin (someone already trusted with the whole organization)
   * whose account is active and verified. Needs a recent sign-in: handing
   * over control is as hard to undo as deleting. The token is the caller's
   * own (AuthGuard verified it and loaded `actorId` from it), so the sign-in
   * checked is always the initiator's.
   */
  async transferOwnership(
    orgId: string,
    actorId: string,
    newOwnerId: string,
    accessToken: string,
  ) {
    await this.assertOwner(orgId, actorId);
    assertRecentSignIn(accessToken);
    if (newOwnerId === actorId) {
      throw new BadRequestException('You already own this organization');
    }

    await this.prisma.$transaction(async (tx) => {
      // Lock the org (one transfer at a time) and the new owner's row, so an
      // account deletion can't remove them midway (it locks the same row).
      await tx.$queryRaw`SELECT id FROM organizations WHERE id = ${orgId} FOR UPDATE`;
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${newOwnerId} FOR UPDATE`;

      const [actor, target] = await Promise.all([
        tx.orgMember.findUnique({
          where: { orgId_userId: { orgId, userId: actorId } },
        }),
        tx.orgMember.findUnique({
          where: { orgId_userId: { orgId, userId: newOwnerId } },
        }),
      ]);
      if (!actor || normalizeOrgRole(actor.role) !== 'owner') {
        throw new ForbiddenException(
          'Only the owner can transfer the organization',
        );
      }
      if (!target)
        throw new NotFoundException("That person isn't in this organization");
      if (normalizeOrgRole(target.role) !== 'admin') {
        throw new BadRequestException(
          'Make them an admin first: ownership can only go to an admin.',
        );
      }
      const user = await tx.user.findUnique({
        where: { id: newOwnerId },
        select: { deletedAt: true, emailVerified: true },
      });
      if (!user || user.deletedAt || !user.emailVerified) {
        throw new BadRequestException(
          "That person's account can't take ownership right now.",
        );
      }

      await tx.organization.update({
        where: { id: orgId },
        data: { ownerId: newOwnerId },
      });
      await tx.orgMember.update({
        where: { id: target.id },
        data: { role: 'owner' },
      });
      await tx.orgMember.update({
        where: { id: actor.id },
        data: { role: 'admin' },
      });
      await this.events.recordWithinTransaction(tx, {
        action: 'ORGANIZATION_OWNERSHIP_TRANSFERRED',
        userId: actorId,
        targetUserId: newOwnerId,
        organizationId: orgId,
        role: 'owner',
        entityType: 'ORGANIZATION',
        entityId: orgId,
        previousState: { ownerId: actorId },
        newState: { ownerId: newOwnerId },
      });
    });

    audit(this.logger, {
      event: 'organization.ownership_transferred',
      correlationId: randomUUID(),
      userId: newOwnerId,
      actorId,
      orgId,
    });
    return { success: true };
  }

  /**
   * Permanently delete the organization and everything in it: locations,
   * shifts, requests, positions, invites and memberships (all cascade from
   * the org row). People's accounts stay. Needs a recent sign-in and the
   * organization's name typed exactly.
   */
  async deleteOrganization(
    orgId: string,
    actorId: string,
    confirmName: string,
    accessToken: string,
  ) {
    await this.assertOwner(orgId, actorId);
    assertRecentSignIn(accessToken);
    const org = await this.prisma.organization.findUnique({
      where: { id: orgId },
      select: { name: true },
    });
    if (!org) throw new NotFoundException('Organization not found');
    if (confirmName.trim() !== org.name.trim()) {
      throw new BadRequestException(
        "Type the organization's name exactly as shown to confirm.",
      );
    }

    const members = await this.prisma.orgMember.count({ where: { orgId } });
    await this.prisma.$transaction([
      this.prisma.organization.delete({ where: { id: orgId } }),
      this.events.outbox({
        action: 'ORGANIZATION_DELETED',
        userId: actorId,
        organizationId: orgId,
        role: 'owner',
        entityType: 'ORGANIZATION',
        entityId: orgId,
        metadata: { memberCount: members },
      }),
    ]);
    audit(this.logger, {
      event: 'organization.deleted',
      correlationId: randomUUID(),
      userId: actorId,
      actorId,
      orgId,
      detail: { members },
    });
    return { success: true };
  }

  private async assertOwner(orgId: string, userId: string) {
    const role = await this.access.getOrgRole(orgId, userId);
    if (role !== 'owner') {
      throw new ForbiddenException('Only the owner can do this');
    }
  }
}
