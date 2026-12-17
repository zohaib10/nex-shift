import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { seedPositions } from '../positions/default-positions';
import { LOCATION_FIELDS } from '../locations/location-fields';
import { resolveTimezone } from '../locations/timezones';
import { PrismaService } from '../prisma/prisma.service';
import { CreateOrgDto } from './dto/create-org.dto';
import { OrgAccessService } from './org-access.service';
import { isOrgAdmin, normalizeLocationRole, normalizeOrgRole } from './roles';
import { TransactionsService } from '../transactions/transactions.service';
import { changedFields } from '../transactions/transaction-event';
import { normalizeUsPhone } from '../common/phone';
import type { UpdateOrgDto } from './dto/update-org.dto';

/** The industry onboarding offers for "something else"; only then is typeOther kept. */
const OTHER_TYPE = 'Other Healthcare';

/** Organizations themselves: creating one (with promo codes) and listing the user's. */
@Injectable()
export class OrganizationsService {
  private readonly logger = new Logger(OrganizationsService.name);

  constructor(
    private prisma: PrismaService,
    private access: OrgAccessService,
    private events: TransactionsService,
  ) {}

  /**
   * Creates the org, its first location, the owner's membership and default
   * positions. Returns the org with that location; onboarding then sends its
   * invites through POST /organizations/:orgId/invite like any other invite.
   */
  async createOrg(userId: string, dto: CreateOrgDto) {
    await this.access.assertCanCreateOrg(userId);
    const org = await this.prisma.$transaction(async (tx) => {
      let maxMembers = 5;

      if (dto.promoId) {
        const promo = await tx.promoCode.findUnique({
          where: { id: dto.promoId },
        });
        if (!promo || !promo.active) {
          throw new BadRequestException('Invalid promo code');
        }
        if (promo.maxUses > 0 && promo.usesCount >= promo.maxUses) {
          throw new BadRequestException(
            'Promo code has reached its usage limit',
          );
        }
        if (promo.expiresAt && promo.expiresAt < new Date()) {
          throw new BadRequestException('Promo code has expired');
        }
        maxMembers = promo.maxMembers;
      }

      const organization = await tx.organization.create({
        data: {
          name: dto.name,
          type: dto.type,
          typeOther: dto.typeOther,
          phone: dto.phone,
          website: dto.website,
          ownerId: userId,
          maxMembers,
        },
      });

      const location = await tx.location.create({
        data: {
          orgId: organization.id,
          name: dto.locationName,
          address: dto.address,
          city: dto.city,
          state: dto.state.toUpperCase(),
          zip: dto.zip,
          timezone: resolveTimezone(dto).timezone,
        },
      });

      await tx.orgMember.create({
        data: {
          orgId: organization.id,
          userId,
          role: 'owner',
        },
      });

      await tx.position.createMany({
        data: seedPositions(dto.type).map((p) => ({
          ...p,
          orgId: organization.id,
        })),
      });

      if (dto.promoId) {
        await tx.promoCode.update({
          where: { id: dto.promoId },
          data: { usesCount: { increment: 1 } },
        });
      }

      await this.events.recordWithinTransaction(tx, {
        action: 'ORGANIZATION_CREATED',
        userId,
        organizationId: organization.id,
        role: 'owner',
        entityType: 'ORGANIZATION',
        entityId: organization.id,
        newState: { name: organization.name, type: dto.type },
        metadata: { promoApplied: !!dto.promoId, firstLocationId: location.id },
      });
      await this.events.recordWithinTransaction(tx, {
        action: 'LOCATION_CREATED',
        userId,
        organizationId: organization.id,
        locationId: location.id,
        entityType: 'LOCATION',
        entityId: location.id,
        newState: {
          name: location.name,
          city: location.city,
          state: location.state,
          timezone: location.timezone,
        },
        metadata: { duringOnboarding: true },
      });

      return {
        ...organization,
        locations: [{ id: location.id, name: location.name }],
      };
    });

    this.logger.log(`org: created id=${org.id} by=${userId}`);
    return org;
  }

  /**
   * Owners and admins edit the details set at onboarding. Fields left out
   * stay as they are; an empty phone or website clears it. The phone is
   * stored as +15551234567. Records ORGANIZATION_UPDATED (business details,
   * no personal data) with the change.
   */
  async updateOrg(orgId: string, actorId: string, dto: UpdateOrgDto) {
    await this.access.assertOrgAdmin(orgId, actorId);
    const org = await this.prisma.organization.findUnique({
      where: { id: orgId },
      select: {
        name: true,
        type: true,
        typeOther: true,
        phone: true,
        website: true,
      },
    });
    if (!org) throw new NotFoundException('Organization not found');

    const next = { ...org };
    if (dto.name !== undefined) {
      next.name = dto.name.trim();
      if (!next.name)
        throw new BadRequestException('Organization name is required');
    }
    if (dto.type !== undefined) {
      next.type = dto.type.trim();
      if (!next.type)
        throw new BadRequestException('Please select your industry type');
    }
    if (dto.typeOther !== undefined)
      next.typeOther = dto.typeOther.trim() || null;
    if (next.type !== OTHER_TYPE) next.typeOther = null;
    if (dto.phone !== undefined) {
      const raw = dto.phone.trim();
      const phone = raw ? normalizeUsPhone(raw) : null;
      if (raw && !phone) {
        throw new BadRequestException('Please enter a valid US phone number');
      }
      next.phone = phone;
    }
    if (dto.website !== undefined) next.website = dto.website.trim() || null;

    const changed = changedFields(org, next);
    if (changed.length) {
      await this.prisma.$transaction([
        this.prisma.organization.update({ where: { id: orgId }, data: next }),
        this.events.outbox({
          action: 'ORGANIZATION_UPDATED',
          userId: actorId,
          organizationId: orgId,
          entityType: 'ORGANIZATION',
          entityId: orgId,
          previousState: org,
          newState: next,
          metadata: { changedFields: changed },
        }),
      ]);
      this.logger.log(
        `org: updated id=${orgId} by=${actorId} fields=${changed.join(',')}`,
      );
    }
    return { id: orgId, ...next };
  }

  async validatePromo(code: string) {
    const promo = await this.prisma.promoCode.findUnique({
      where: { code: code.toUpperCase() },
    });

    if (!promo) {
      return { valid: false, message: 'Invalid promo code' };
    }

    if (!promo.active) {
      return { valid: false, message: 'This promo code is no longer active' };
    }

    if (promo.maxUses > 0 && promo.usesCount >= promo.maxUses) {
      return {
        valid: false,
        message: 'This promo code has reached its maximum uses',
      };
    }

    if (promo.expiresAt && promo.expiresAt < new Date()) {
      return { valid: false, message: 'This promo code has expired' };
    }

    return {
      valid: true,
      promoId: promo.id,
      maxMembers: promo.maxMembers,
    };
  }

  /**
   * The user's organizations with their role. Admins and owners get every
   * location (as manager); members get only the locations they belong to.
   */
  async getUserOrgs(userId: string) {
    const [memberships, locationRows] = await Promise.all([
      this.prisma.orgMember.findMany({
        where: { userId },
        include: {
          org: {
            select: {
              id: true,
              name: true,
              type: true,
              typeOther: true,
              phone: true,
              website: true,
              locations: {
                select: LOCATION_FIELDS,
                orderBy: { createdAt: 'asc' },
              },
            },
          },
        },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.locationMember.findMany({
        where: { userId },
        select: { locationId: true, role: true },
      }),
    ]);
    const locationRole = new Map(
      locationRows.map((r) => [r.locationId, normalizeLocationRole(r.role)]),
    );

    return memberships.map((m) => {
      const role = normalizeOrgRole(m.role);
      const locations = isOrgAdmin(role)
        ? m.org.locations.map((l) => ({
            ...l,
            role: 'manager',
          }))
        : m.org.locations
            .filter((l) => locationRole.has(l.id))
            .map((l) => ({ ...l, role: locationRole.get(l.id)! }));
      return {
        id: m.org.id,
        name: m.org.name,
        type: m.org.type,
        typeOther: m.org.typeOther,
        phone: m.org.phone,
        website: m.org.website,
        role,
        locations,
      };
    });
  }

  async hasMembership(userId: string) {
    const membership = await this.prisma.orgMember.findFirst({
      where: { userId },
      include: {
        org: {
          select: {
            id: true,
            name: true,
            locations: {
              select: { id: true, name: true },
              orderBy: { createdAt: 'asc' },
            },
          },
        },
      },
    });
    return {
      hasMembership: !!membership,
      organization: membership
        ? {
            id: membership.org.id,
            name: membership.org.name,
            locations: membership.org.locations,
          }
        : null,
    };
  }
}
