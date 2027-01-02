import { randomUUID } from 'crypto';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { OrgAccessService } from '../organizations/org-access.service';
import {
  isOrgAdmin,
  normalizeLocationRole,
  type LocationRole,
  type OrgRole,
} from '../organizations/roles';
import {
  aiAccessRole,
  rolesVisibleTo,
  scopeCovers,
  scopeEntry,
  type AiAccessRole,
} from './ai-access';
import {
  boundHistory,
  HISTORY_MAX_MESSAGES,
  type HistoryMessage,
} from './ai-history';
import { actionView, type ActionProposal } from './actions/action';
import { ChatDto } from './dto/chat.dto';

/** What the person can see in the conversation's scope, checked on this request. */
export interface AiAccess {
  accessRole: AiAccessRole;
  /** Org-wide conversations of non-admins: "<locationId>:<role>" per location (ai-access.ts). */
  scope: string[];
  orgRole: OrgRole | null;
  locationRole: LocationRole | null;
  organization: { id: string; name: string; type: string } | null;
  location: { id: string; name: string; timezone: string | null } | null;
  /**
   * The timezone "today" and dates mean: the location's, or in an
   * organization-wide chat the one its locations share (else UTC).
   */
  timezone: string;
}

/** A conversation ready for one exchange. New ones aren't saved until it succeeds. */
export interface PreparedConversation {
  id: string;
  isNew: boolean;
  orgId: string | null;
  locationId: string | null;
  access: AiAccess;
  history: HistoryMessage[];
  /** A proposed change still waiting for the person's answer. */
  pendingAction: { id: string; summary: string } | null;
}

export const CONVERSATION_GONE = {
  code: 'AI_CONVERSATION_GONE',
  message: 'This conversation is no longer available. Start a new one.',
};

/** How long a proposed change can be confirmed. */
export const ACTION_TTL_MS = 10 * 60_000;

/** Messages scanned for history, before the access filter. */
const HISTORY_SCAN = HISTORY_MAX_MESSAGES * 4;
const TITLE_MAX = 80;
const LIST_MAX = 50;
const PAGE_MAX = 50;

const clipTitle = (text: string) => {
  const t = text.replace(/\s+/g, ' ').trim();
  return t.length > TITLE_MAX ? `${t.slice(0, TITLE_MAX - 1)}…` : t;
};

/** One saved turn: the person's message and the assistant's answer. */
export interface TurnToSave {
  userMessage: string;
  assistantMessage: string;
  /** Model, steps, tool names, tokens: never reasoning or tool payloads. */
  metadata?: Prisma.InputJsonObject;
  /** A change the model proposed this turn, saved pending with the answer. */
  proposal?: ActionProposal | null;
}

/**
 * AI conversations: one person's, scoped to nothing, an organization, or one
 * of its locations. The scope is fixed when the conversation is created and
 * access to it is checked again on every request, so someone removed from a
 * location can't keep using a conversation about it, and history written
 * with more access than they have now isn't replayed or shown (ai-access.ts).
 */
@Injectable()
export class AiConversationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly orgAccess: OrgAccessService,
  ) {}

  async prepare(userId: string, dto: ChatDto): Promise<PreparedConversation> {
    if (!dto.conversationId) {
      const orgId = dto.orgId ?? null;
      const locationId = dto.locationId ?? null;
      const access = await this.resolveAccess(userId, orgId, locationId);
      return {
        id: randomUUID(),
        isNew: true,
        orgId,
        locationId,
        access,
        history: [],
        pendingAction: null,
      };
    }

    const conversation = await this.owned(userId, dto.conversationId);
    if (
      (dto.orgId !== undefined && dto.orgId !== conversation.organizationId) ||
      (dto.locationId !== undefined &&
        dto.locationId !== conversation.locationId)
    ) {
      throw new BadRequestException(
        'A conversation stays with the organization and location it started in. Start a new one.',
      );
    }

    const access = await this.resolveAccess(
      userId,
      conversation.organizationId,
      conversation.locationId,
    );
    const [history, pendingAction] = await Promise.all([
      this.loadHistory(conversation.id, access),
      this.prisma.aiAction.findFirst({
        where: {
          conversationId: conversation.id,
          status: 'pending',
          expiresAt: { gt: new Date() },
        },
        orderBy: { createdAt: 'desc' },
        select: { id: true, summary: true },
      }),
    ]);
    return {
      id: conversation.id,
      isNew: false,
      orgId: conversation.organizationId,
      locationId: conversation.locationId,
      access,
      history,
      pendingAction,
    };
  }

  /**
   * Saves the question and answer, creating the conversation first if it's
   * new, so a failed answer leaves nothing behind. A proposed change is saved
   * with them, pending, and replaces any other pending one in the
   * conversation (one at a time, so "yes" has one meaning).
   */
  async saveTurn(
    userId: string,
    conversation: PreparedConversation,
    turn: TurnToSave,
  ) {
    const { accessRole, scope } = conversation.access;
    return this.prisma.$transaction(async (tx) => {
      await this.touch(tx, userId, conversation, turn.userMessage);

      let action: ReturnType<typeof actionView> | null = null;
      if (turn.proposal) {
        await tx.aiAction.updateMany({
          where: { conversationId: conversation.id, status: 'pending' },
          data: { status: 'cancelled', decidedAt: new Date() },
        });
        const created = await tx.aiAction.create({
          data: {
            conversationId: conversation.id,
            userId,
            organizationId: conversation.orgId,
            // A location chat's changes are always for its location; an
            // organization-wide chat's may name one (resolved and checked).
            locationId:
              conversation.locationId ??
              (conversation.orgId ? turn.proposal.locationId : null) ??
              null,
            kind: turn.proposal.kind,
            args: turn.proposal.args as Prisma.InputJsonObject,
            summary: turn.proposal.summary,
            expiresAt: new Date(Date.now() + ACTION_TTL_MS),
          },
        });
        action = actionView(created);
      }

      // Two inserts, in order: seq gives the question the lower number.
      await tx.aiMessage.create({
        data: {
          conversationId: conversation.id,
          role: 'user',
          accessRole,
          accessScope: scope,
          content: turn.userMessage,
        },
      });
      const answer = await tx.aiMessage.create({
        data: {
          conversationId: conversation.id,
          role: 'assistant',
          accessRole,
          accessScope: scope,
          content: turn.assistantMessage,
          metadata: turn.metadata,
          actionId: action?.id,
        },
        select: { id: true },
      });
      return { messageId: answer.id, action };
    });
  }

  /**
   * One more message in an existing conversation (a confirmed change's
   * result), under the same lock as saveTurn. Returns null when the
   * conversation or account went away meanwhile.
   */
  async appendMessage(
    userId: string,
    conversationId: string,
    access: AiAccess,
    message: {
      role: 'user' | 'assistant';
      content: string;
      actionId?: string;
    },
  ) {
    return this.prisma
      .$transaction(async (tx) => {
        await this.lockUser(tx, userId);
        const touched = await tx.aiConversation.updateMany({
          where: { id: conversationId, userId },
          data: { updatedAt: new Date() },
        });
        if (touched.count !== 1) return null;
        return tx.aiMessage.create({
          data: {
            conversationId,
            role: message.role,
            accessRole: access.accessRole,
            accessScope: access.scope,
            content: message.content,
            actionId: message.actionId,
          },
          select: { id: true, content: true },
        });
      })
      .catch((e: unknown) => {
        if (e instanceof UnauthorizedException) return null;
        throw e;
      });
  }

  /**
   * The person's conversations in exactly one scope (none, an organization,
   * or a location), newest first, so the apps never mix scopes. Access to
   * the scope is checked first.
   */
  async list(
    userId: string,
    scope: { orgId?: string; locationId?: string },
    page: { cursor?: string; limit?: number },
  ) {
    const orgId = scope.orgId ?? null;
    const locationId = scope.locationId ?? null;
    await this.resolveAccess(userId, orgId, locationId);
    const take = Math.min(Math.max(page.limit ?? 20, 1), LIST_MAX);
    const rows = await this.prisma.aiConversation.findMany({
      where: { userId, organizationId: orgId, locationId },
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
      take: take + 1,
      ...(page.cursor ? { cursor: { id: page.cursor }, skip: 1 } : {}),
      select: { id: true, title: true, createdAt: true, updatedAt: true },
    });
    return {
      conversations: rows.slice(0, take).map((c) => ({
        id: c.id,
        title: c.title || 'Conversation',
        createdAt: c.createdAt,
        updatedAt: c.updatedAt,
      })),
      nextCursor: rows.length > take ? rows[take - 1].id : null,
    };
  }

  /**
   * A page of messages, newest first, with the same access rules as the
   * model's history: messages written with more access than the person has
   * now come back as `hidden`, without their text or action.
   */
  async messages(
    userId: string,
    conversationId: string,
    page: { before?: string; limit?: number },
  ) {
    const conversation = await this.owned(userId, conversationId);
    const access = await this.resolveAccess(
      userId,
      conversation.organizationId,
      conversation.locationId,
    );
    const take = Math.min(Math.max(page.limit ?? 30, 1), PAGE_MAX);
    const before =
      page.before && /^\d+$/.test(page.before) ? page.before : null;
    const rows = await this.prisma.aiMessage.findMany({
      where: {
        conversationId,
        ...(before ? { seq: { lt: BigInt(before) } } : {}),
      },
      orderBy: { seq: 'desc' },
      take: take + 1,
      select: {
        id: true,
        seq: true,
        role: true,
        content: true,
        accessRole: true,
        accessScope: true,
        createdAt: true,
        action: true,
      },
    });
    const visibleRoles = rolesVisibleTo(access.accessRole);
    const items = rows.slice(0, take).map((m) => {
      const visible =
        visibleRoles.includes(m.accessRole as AiAccessRole) &&
        scopeCovers(access.scope, m.accessScope);
      return {
        id: m.id,
        cursor: m.seq.toString(),
        role: m.role,
        createdAt: m.createdAt,
        ...(visible
          ? {
              content: m.content,
              action: m.action ? actionView(m.action) : null,
            }
          : { hidden: true as const, content: null, action: null }),
      };
    });
    return {
      conversation: {
        id: conversation.id,
        title: conversation.title || 'Conversation',
        orgId: conversation.organizationId,
        locationId: conversation.locationId,
      },
      messages: items,
      nextBefore: rows.length > take ? items[items.length - 1].cursor : null,
    };
  }

  /** Deletes one of the person's conversations, with its messages and actions. */
  async remove(userId: string, conversationId: string) {
    const { count } = await this.prisma.aiConversation.deleteMany({
      where: { id: conversationId, userId },
    });
    if (!count) throw new NotFoundException('Conversation not found');
    return { success: true };
  }

  /** The person's access in a scope, checked now (404 if they've lost it). */
  async resolveAccess(
    userId: string,
    orgId: string | null,
    locationId: string | null,
  ): Promise<AiAccess> {
    if (locationId && !orgId) {
      throw new BadRequestException(
        'Choose an organization along with the location',
      );
    }
    if (!orgId) {
      return {
        accessRole: 'none',
        scope: [],
        orgRole: null,
        locationRole: null,
        organization: null,
        location: null,
        timezone: 'UTC',
      };
    }

    const [scoped, organization] = await Promise.all([
      locationId
        ? this.orgAccess.assertCanAccessLocation(orgId, locationId, userId)
        : this.orgAccess.getOrgRole(orgId, userId).then((orgRole) => ({
            orgRole,
            location: null,
            locationRole: null,
          })),
      this.prisma.organization.findUnique({
        where: { id: orgId },
        select: { id: true, name: true, type: true },
      }),
    ]);
    if (!organization) throw new NotFoundException('Organization not found');

    const { orgRole, location, locationRole } = scoped;
    if (location) {
      return {
        accessRole: aiAccessRole({
          orgRole,
          locationRole,
          hasLocation: true,
          managesAnyLocation: false,
        }),
        scope: [],
        orgRole,
        locationRole,
        organization,
        location,
        timezone: location.timezone || 'UTC',
      };
    }

    const [memberships, timezone] = await Promise.all([
      isOrgAdmin(orgRole)
        ? Promise.resolve([])
        : this.prisma.locationMember.findMany({
            where: { userId, location: { orgId } },
            select: { locationId: true, role: true },
          }),
      this.sharedTimezone(orgId),
    ]);
    const roles = memberships.map((m) => ({
      locationId: m.locationId,
      role: normalizeLocationRole(m.role),
    }));
    return {
      accessRole: aiAccessRole({
        orgRole,
        locationRole: null,
        hasLocation: false,
        managesAnyLocation: roles.some((r) => r.role === 'manager'),
      }),
      scope: roles.map((r) => scopeEntry(r.locationId, r.role)).sort(),
      orgRole,
      locationRole: null,
      organization,
      location: null,
      timezone,
    };
  }

  /** The conversation, if it's the person's. 404 otherwise, so ids can't be probed. */
  private async owned(userId: string, id: string) {
    const conversation = await this.prisma.aiConversation.findFirst({
      where: { id, userId },
      select: { id: true, organizationId: true, locationId: true, title: true },
    });
    if (!conversation) throw new NotFoundException('Conversation not found');
    return conversation;
  }

  /**
   * Holds a share lock on the user row for the rest of the transaction:
   * account deletion takes it FOR UPDATE, so a chat finishing while the
   * account is deleted either lands before (and is deleted with it) or sees
   * the deletion and saves nothing.
   */
  async lockUser(tx: Prisma.TransactionClient, userId: string) {
    const rows = await tx.$queryRaw<{ deletedAt: Date | null }[]>`
      SELECT "deletedAt" FROM users WHERE id = ${userId} FOR SHARE`;
    if (!rows.length || rows[0].deletedAt) {
      throw new UnauthorizedException();
    }
  }

  /** Locks the user, then creates the conversation or bumps its updatedAt. */
  private async touch(
    tx: Prisma.TransactionClient,
    userId: string,
    conversation: PreparedConversation,
    firstMessage: string,
  ) {
    await this.lockUser(tx, userId);
    if (conversation.isNew) {
      await tx.aiConversation.create({
        data: {
          id: conversation.id,
          userId,
          organizationId: conversation.orgId,
          locationId: conversation.locationId,
          title: clipTitle(firstMessage),
        },
      });
      return;
    }
    // Only updatedAt changes: the scope is never written after creation.
    const touched = await tx.aiConversation.updateMany({
      where: { id: conversation.id, userId },
      data: { updatedAt: new Date() },
    });
    if (touched.count !== 1) throw new NotFoundException(CONVERSATION_GONE);
  }

  /** The most recent history the model may see, oldest first. */
  private async loadHistory(conversationId: string, access: AiAccess) {
    const rows = await this.prisma.aiMessage.findMany({
      where: {
        conversationId,
        accessRole: { in: rolesVisibleTo(access.accessRole) },
      },
      orderBy: { seq: 'desc' },
      take: HISTORY_SCAN,
      select: { role: true, content: true, accessScope: true },
    });
    const visible: HistoryMessage[] = [];
    for (const r of rows) {
      // Stop at the first message they can't see: the model never gets a
      // conversation with holes in it.
      if (!scopeCovers(access.scope, r.accessScope)) break;
      visible.push({ role: r.role, content: r.content });
      if (visible.length === HISTORY_MAX_MESSAGES) break;
    }
    return boundHistory(visible);
  }

  private async sharedTimezone(orgId: string) {
    const zones = await this.prisma.location.findMany({
      where: { orgId, timezone: { not: null } },
      select: { timezone: true },
      distinct: ['timezone'],
      take: 2,
    });
    return zones.length === 1 && zones[0].timezone ? zones[0].timezone : 'UTC';
  }
}
