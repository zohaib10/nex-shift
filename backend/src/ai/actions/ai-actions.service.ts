import {
  ConflictException,
  GoneException,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import type { AiAction, Prisma } from '@prisma/client';
import { currentRequest, runWithRequest } from '../../common/request-context';
import { PrismaService } from '../../prisma/prisma.service';
import { TransactionsService } from '../../transactions/transactions.service';
import {
  AiConversationService,
  type AiAccess,
} from '../ai-conversation.service';
import { AiToolsService } from '../ai-tools.service';
import {
  actionView,
  type ActionContext,
  type ActionView,
  type FollowUp,
} from './action';
import { ACTION_TTL_MS } from '../ai-conversation.service';
import { ACTIONS_BY_NAME } from './index';

export interface ActionOutcome {
  action: ActionView;
  /** A follow-up change the server offered right away (publish what was just drafted), pending. */
  next?: ActionView;
  /** The assistant's reply about it, saved in the conversation (null if nothing new was said). */
  message: { id: string; content: string } | null;
}

const FAILED_GENERIC =
  'That change couldn’t be completed right now. Check the app to see where things stand before trying again.';

/**
 * Confirming or cancelling a change the assistant proposed. A change runs at
 * most once: confirming claims it with one conditional update (pending and
 * not expired -> executing), so a retry, a double tap or two devices can't
 * run it twice; whoever loses the race gets the current state. Before it
 * runs, the person's access to the conversation's scope is checked again,
 * the action must still be offered to them, and the stored arguments are
 * validated; then the domain service runs it with its own access checks.
 * Business events come from those services as usual, marked source AI.
 */
@Injectable()
export class AiActionsService {
  private readonly logger = new Logger(AiActionsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly conversations: AiConversationService,
    private readonly tools: AiToolsService,
    private readonly events: TransactionsService,
  ) {}

  async confirm(userId: string, actionId: string): Promise<ActionOutcome> {
    const claimed = await this.claim(userId, actionId);
    if ('outcome' in claimed) return claimed.outcome;
    const row = claimed.row;
    const started = Date.now();

    let access: AiAccess | null = null;
    let status: 'succeeded' | 'failed';
    let resultMessage: string;
    let result: Prisma.InputJsonObject | undefined;
    let errorCode: string | null = null;
    let offer: FollowUp | null = null;
    let offerCtx: ActionContext | null = null;
    try {
      access = await this.conversations.resolveAccess(
        userId,
        row.organizationId,
        row.locationId,
      );
      const def = ACTIONS_BY_NAME.get(row.kind);
      const ctx: ActionContext = Object.freeze({
        userId,
        orgId: row.organizationId,
        locationId: row.locationId,
        orgRole: access.orgRole,
        accessRole: access.accessRole,
        timezone: access.timezone,
      });
      if (!def || !def.available(ctx)) {
        throw new HttpException('You can no longer make this change.', 403);
      }
      const args = def.args.parse(row.args);
      const done = await asAi(() => def.execute(this.tools.deps, ctx, args));
      status = 'succeeded';
      resultMessage = done.message;
      result = done.result;
      offer = def.followUp?.(ctx, args, done) ?? null;
      offerCtx = ctx;
    } catch (e) {
      status = 'failed';
      if (e instanceof HttpException && e.getStatus() < 500) {
        resultMessage = `That didn’t go through: ${e.message}`;
        errorCode = `HTTP_${e.getStatus()}`;
      } else {
        resultMessage = FAILED_GENERIC;
        errorCode = 'ERROR';
        this.logger.error(
          `ai: action failed id=${row.id} kind=${row.kind} by=${userId}: ${(e as Error)?.name ?? 'Error'}`,
        );
      }
    }

    const finished = await this.prisma.aiAction.update({
      where: { id: row.id },
      data: {
        status,
        resultMessage,
        result,
        errorCode,
        completedAt: new Date(),
      },
    });
    // Offer the follow-up (e.g. publishing the new drafts) as its own
    // pending change, on the done message, so Confirm / Cancel sit right there.
    const next =
      offer && offerCtx
        ? await this.proposeFollowUp(row, offerCtx, offer)
        : null;
    const said = offer
      ? `${resultMessage} ${next ? offer.ask : offer.otherwise}`
      : resultMessage;
    const message = await this.conversations.appendMessage(
      userId,
      row.conversationId,
      access ?? NO_ACCESS,
      { role: 'assistant', content: said, actionId: next?.id ?? row.id },
    );
    this.logger.log(
      `ai: action ${status} id=${row.id} kind=${row.kind} conversation=${row.conversationId} org=${row.organizationId ?? '-'} by=${userId} ms=${Date.now() - started}${errorCode ? ` code=${errorCode}` : ''}`,
    );
    this.record(finished, Date.now() - started);
    return {
      action: actionView(finished),
      message,
      ...(next ? { next: actionView(next) } : {}),
    };
  }

  /**
   * Prepares and saves a follow-up change as pending, exactly like a
   * proposal from the model (availability, input and args validated,
   * prepare's access checks). Null when it can't be offered; never throws.
   */
  private async proposeFollowUp(
    row: AiAction,
    ctx: ActionContext,
    offer: FollowUp,
  ): Promise<AiAction | null> {
    try {
      const def = ACTIONS_BY_NAME.get(offer.change);
      if (!def || !def.available(ctx)) return null;
      const input = def.input.parse(offer.input);
      const prepared = await def.prepare(this.tools.deps, ctx, input);
      const args = def.args.parse(prepared.args);
      return await this.prisma.$transaction(async (tx) => {
        await tx.aiAction.updateMany({
          where: { conversationId: row.conversationId, status: 'pending' },
          data: { status: 'cancelled', decidedAt: new Date() },
        });
        return tx.aiAction.create({
          data: {
            conversationId: row.conversationId,
            userId: row.userId,
            organizationId: row.organizationId,
            locationId: row.locationId,
            kind: def.name,
            args: args as Prisma.InputJsonObject,
            summary: prepared.summary,
            expiresAt: new Date(Date.now() + ACTION_TTL_MS),
          },
        });
      });
    } catch (e) {
      this.logger.warn(
        `ai: follow-up not offered after=${row.id} kind=${offer.change}: ${(e as Error)?.name ?? 'Error'}`,
      );
      return null;
    }
  }

  async cancel(userId: string, actionId: string): Promise<ActionOutcome> {
    const { count } = await this.prisma.aiAction.updateMany({
      where: { id: actionId, userId, status: 'pending' },
      data: { status: 'cancelled', decidedAt: new Date() },
    });
    const row = await this.owned(userId, actionId);
    if (!count) return { action: actionView(row), message: null };
    const access = await this.conversations
      .resolveAccess(userId, row.organizationId, row.locationId)
      .catch(() => NO_ACCESS);
    const message = await this.conversations.appendMessage(
      userId,
      row.conversationId,
      access,
      {
        role: 'assistant',
        content: 'Okay, I won’t make that change.',
        actionId: row.id,
      },
    );
    this.logger.log(
      `ai: action cancelled id=${row.id} kind=${row.kind} by=${userId}`,
    );
    this.record(row, 0);
    return { action: actionView(row), message };
  }

  /**
   * Takes the action for running, or says why it can't be run: already done
   * (the same outcome again, so a retry is harmless), running, cancelled, or
   * expired. Holds the user row's share lock like saving a chat does, so an
   * account being deleted can't have a change start after it.
   */
  private async claim(
    userId: string,
    actionId: string,
  ): Promise<{ row: AiAction } | { outcome: ActionOutcome }> {
    const now = new Date();
    const count = await this.prisma.$transaction(async (tx) => {
      await this.conversations.lockUser(tx, userId);
      const claimed = await tx.aiAction.updateMany({
        where: {
          id: actionId,
          userId,
          status: 'pending',
          expiresAt: { gt: now },
        },
        data: { status: 'executing', decidedAt: now },
      });
      return claimed.count;
    });
    const row = await this.owned(userId, actionId);
    if (count === 1) return { row };

    switch (row.status) {
      case 'succeeded':
      case 'failed':
        return { outcome: { action: actionView(row), message: null } };
      case 'executing':
        throw new ConflictException({
          code: 'AI_ACTION_IN_PROGRESS',
          message: 'That change is already being made.',
        });
      case 'pending':
        await this.prisma.aiAction.updateMany({
          where: { id: row.id, status: 'pending' },
          data: { status: 'expired' },
        });
        this.record({ ...row, status: 'expired' }, 0);
        throw new GoneException({
          code: 'AI_ACTION_EXPIRED',
          message: 'That proposal has expired. Ask again to get a fresh one.',
        });
      default:
        throw new ConflictException({
          code: 'AI_ACTION_CLOSED',
          message:
            row.status === 'cancelled'
              ? 'That change was cancelled.'
              : 'That proposal has expired. Ask again to get a fresh one.',
        });
    }
  }

  private async owned(userId: string, actionId: string) {
    const row = await this.prisma.aiAction.findFirst({
      where: { id: actionId, userId },
    });
    if (!row) throw new NotFoundException('Action not found');
    return row;
  }

  /** An analytics event per decision; ids, kind and outcome only. Never throws. */
  private record(a: AiAction, durationMs: number) {
    this.events.record({
      action: 'AI_ACTION_COMPLETED',
      userId: a.userId,
      organizationId: a.organizationId ?? undefined,
      locationId: a.locationId ?? undefined,
      entityType: 'AI_ACTION',
      entityId: a.id,
      source: 'AI',
      status: a.status === 'failed' ? 'FAILURE' : 'SUCCESS',
      durationMs,
      errorCode: a.errorCode ?? undefined,
      metadata: { kind: a.kind, outcome: a.status },
    });
  }
}

const NO_ACCESS: AiAccess = {
  accessRole: 'none',
  scope: [],
  orgRole: null,
  locationRole: null,
  organization: null,
  location: null,
  timezone: 'UTC',
};

/** Runs `fn` with the request marked as the assistant's, so business events say source AI. */
function asAi<T>(fn: () => Promise<T>): Promise<T> {
  const ctx = currentRequest() ?? { requestId: randomUUID(), client: 'other' };
  return runWithRequest({ ...ctx, via: 'ai' }, fn);
}
