import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import type { User } from '@prisma/client';
import { isOrgAdmin, normalizeOrgRole } from '../organizations/roles';
import { PrismaService } from '../prisma/prisma.service';
import { cleanActivityMetadata } from './activity';
import type {
  ActivityBatchDto,
  ActivityEventDto,
} from './dto/activity-batch.dto';
import type { TransactionAction, TransactionEvent } from './transaction-event';
import { TransactionsService, uuidFromKey } from './transactions.service';

/** Batches per person per minute; the apps send one every few seconds at most. */
const RATE_LIMIT = 30;
const WINDOW_MS = 60_000;
/** Events older than this, or this far in the future, are refused (bad clocks, replays). */
const MAX_AGE_MS = 7 * 86_400_000;
const MAX_SKEW_MS = 5 * 60_000;

/**
 * Takes the apps' activity batches: checks each event (allowed action, sane
 * time, an organization and location the person really belongs to), builds
 * it as the server sees it (who from the token, source and platform from the
 * request), and queues it for Kafka without waiting. Ids are derived from the
 * person and the app's id, so a retried batch collapses into one and an app
 * can never reuse a server event's id. Nothing is collected while Kafka is off.
 */
@Injectable()
export class ActivityService {
  private readonly windows = new Map<
    string,
    { start: number; count: number }
  >();

  constructor(
    private readonly prisma: PrismaService,
    private readonly events: TransactionsService,
  ) {}

  async ingest(user: User, dto: ActivityBatchDto) {
    if (!this.events.collecting()) {
      return { accepted: 0, rejected: 0, collected: false };
    }
    this.rateLimit(user.id);

    const allowed = await this.allowedScopes(user.id, dto.events);
    const now = Date.now();
    const built: TransactionEvent[] = [];
    let rejected = 0;
    for (const e of dto.events) {
      const at = Date.parse(e.timestamp);
      const inScope =
        (!e.organizationId || allowed.orgs.has(e.organizationId)) &&
        (!e.locationId ||
          allowed.locations.get(e.locationId) ===
            (e.organizationId ?? allowed.locationOrg.get(e.locationId)));
      if (!inScope || at < now - MAX_AGE_MS || at > now + MAX_SKEW_MS) {
        rejected++;
        continue;
      }
      const action = e.action as TransactionAction;
      const metadata = cleanActivityMetadata(e.metadata);
      built.push(
        this.events.build({
          eventId: uuidFromKey(`client:${user.id}:${e.eventId}`),
          timestamp: new Date(at).toISOString(),
          action,
          userId: user.id,
          organizationId:
            e.organizationId ?? allowed.locationOrg.get(e.locationId ?? ''),
          locationId: e.locationId,
          sessionId: e.sessionId,
          timezone: e.timezone,
          osVersion: e.osVersion,
          // The app says these happened; the server can't verify them.
          metadata: { ...metadata, reportedBy: 'CLIENT' },
        }),
      );
    }
    const accepted = this.events.enqueue(built);
    return {
      accepted,
      rejected: rejected + (built.length - accepted),
      collected: true,
    };
  }

  /**
   * The organizations (and their locations) this person may tag events
   * with: their memberships, and locations they're placed at or, for admins,
   * any in the org. Two queries per batch, only for the ids it mentions.
   */
  private async allowedScopes(userId: string, events: ActivityEventDto[]) {
    const orgIds = [
      ...new Set(
        events.map((e) => e.organizationId).filter((x): x is string => !!x),
      ),
    ];
    const locIds = [
      ...new Set(
        events.map((e) => e.locationId).filter((x): x is string => !!x),
      ),
    ];
    const [memberships, locations] = await Promise.all([
      orgIds.length || locIds.length
        ? this.prisma.orgMember.findMany({
            where: { userId },
            select: { orgId: true, role: true },
          })
        : [],
      locIds.length
        ? this.prisma.location.findMany({
            where: { id: { in: locIds } },
            select: {
              id: true,
              orgId: true,
              members: { where: { userId }, select: { userId: true } },
            },
          })
        : [],
    ]);
    const roleIn = new Map(
      memberships.map((m) => [m.orgId, normalizeOrgRole(m.role)]),
    );
    const orgs = new Set(orgIds.filter((id) => roleIn.has(id)));
    /** locationId → its orgId, for locations this person may see. */
    const allowedLocations = new Map<string, string>();
    const locationOrg = new Map<string, string>();
    for (const l of locations) {
      const role = roleIn.get(l.orgId);
      if (role && (isOrgAdmin(role) || l.members.length > 0)) {
        allowedLocations.set(l.id, l.orgId);
        locationOrg.set(l.id, l.orgId);
      }
    }
    return { orgs, locations: allowedLocations, locationOrg };
  }

  /** A fixed window per person, in memory (per instance). Bounded: old windows are pruned. */
  private rateLimit(userId: string) {
    const now = Date.now();
    if (this.windows.size > 10_000) {
      for (const [k, w] of this.windows)
        if (now - w.start > WINDOW_MS) this.windows.delete(k);
    }
    const w = this.windows.get(userId);
    if (!w || now - w.start > WINDOW_MS) {
      this.windows.set(userId, { start: now, count: 1 });
      return;
    }
    if (++w.count > RATE_LIMIT) {
      throw new HttpException(
        'Too many requests',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }
}
