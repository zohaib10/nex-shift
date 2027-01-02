import { createGroq } from '@ai-sdk/groq';
import {
  ConflictException,
  HttpException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { isStepCount, streamText, type ToolSet } from 'ai';
import { addDays, dateKeyIn, weekdayOf } from '../common/zoned-time';
import { ORG_TYPES } from '../positions/default-positions';
import { TransactionsService } from '../transactions/transactions.service';
import { ProposalBox, type ActionView } from './actions/action';
import { AiActionsService } from './actions/ai-actions.service';
import {
  AiConversationService,
  type PreparedConversation,
} from './ai-conversation.service';
import { AiToolsService } from './ai-tools.service';
import { emptyResponse, toAiHttpException } from './ai-errors';
import { replyTo } from './ai-replies';
import { ChatDto } from './dto/chat.dto';
import { buildSystemPrompt } from './prompts/system.prompt';

/** Model calls per chat: tool rounds plus the answer. The last one can't call tools. */
export const MAX_STEPS = 5;
const TIMEOUT_MS = 30_000;
/** Per model call; gpt-oss reasons before answering, and that counts too. */
const MAX_OUTPUT_TOKENS = 1_000;
const DEFAULT_MODEL = 'openai/gpt-oss-20b';
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/**
 * What the apps see while a chat runs (POST /ai/chat/stream, one JSON object
 * per line). Status names what's happening, never the model's reasoning;
 * deltas are the answer as it's written (a later status means the text so far
 * was a preamble to a tool call: clear it); `done` has the saved answer,
 * which is what to keep.
 */
export type AiStreamEvent =
  | {
      type: 'status';
      state:
        | 'thinking'
        | 'retrieving'
        | 'preparing_action'
        | 'responding'
        | 'executing';
    }
  | { type: 'delta'; text: string }
  | ({ type: 'done' } & ChatResult)
  | { type: 'error'; code: string; message: string };

export interface ChatResult {
  conversationId: string;
  message: string;
  /** A change proposed (Confirm / Cancel) or just decided, when there is one. */
  action?: ActionView;
}

export const aiEnabled = () => process.env.AI_ENABLED === 'true';

export function assertAiEnabled() {
  if (!aiEnabled()) {
    throw new ServiceUnavailableException({
      code: 'AI_DISABLED',
      message: 'The assistant is turned off right now.',
    });
  }
}

/**
 * One question, one answer, in a conversation the person owns. Off unless
 * AI_ENABLED=true. One chat at a time per person (per instance), on top of
 * the per-minute limit in AiThrottlerGuard. Streaming and non-streaming chats
 * run the same code; the latter ignores the events.
 */
@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);
  private readonly activeRequests = new Set<string>();
  private readonly modelId = process.env.AI_MODEL || DEFAULT_MODEL;
  private readonly groq = createGroq({ apiKey: process.env.GROQ_API_KEY });

  constructor(
    private readonly conversations: AiConversationService,
    private readonly tools: AiToolsService,
    private readonly actions: AiActionsService,
    private readonly events: TransactionsService,
  ) {}

  async chat(
    userId: string,
    dto: ChatDto,
    emit: (e: AiStreamEvent) => void = () => {},
    hints: { intent?: string | null } = {},
  ): Promise<ChatResult> {
    assertAiEnabled();
    if (this.activeRequests.has(userId)) {
      throw new ConflictException({
        code: 'AI_IN_PROGRESS',
        message: 'The assistant is still answering your last message.',
      });
    }

    this.activeRequests.add(userId);
    const started = Date.now();
    let conversation: PreparedConversation | null = null;
    try {
      conversation = await this.conversations.prepare(userId, dto);
      const reply = conversation.pendingAction ? replyTo(dto.message) : null;
      if (reply && conversation.pendingAction) {
        // "yes" / "cancel" to a proposed change: decided here, not by the model.
        return await this.answerPending(
          userId,
          conversation,
          conversation.pendingAction.id,
          reply,
          dto.message,
          emit,
        );
      }
      const result = await this.runModel(
        userId,
        conversation,
        dto,
        emit,
        started,
        hints,
      );
      emit({ type: 'done', ...result });
      return result;
    } catch (e) {
      const { exception, failure } = toAiHttpException(e);
      if (failure) {
        const log =
          failure === 'provider_rejected' ||
          failure === 'database' ||
          failure === 'unknown'
            ? 'error'
            : 'warn';
        this.logger[log](
          `ai: chat failed reason=${failure} by=${userId} ms=${Date.now() - started} error=${(e as Error)?.name ?? 'unknown'}`,
        );
        this.events.record({
          action: 'AI_CHAT_FAILED',
          userId,
          organizationId: conversation?.orgId ?? undefined,
          locationId: conversation?.locationId ?? undefined,
          source: 'AI',
          status: 'FAILURE',
          durationMs: Date.now() - started,
          errorCode: codeOf(exception),
          metadata: { model: this.modelId, failure },
        });
      }
      throw exception;
    } finally {
      this.activeRequests.delete(userId);
    }
  }

  private async runModel(
    userId: string,
    conversation: PreparedConversation,
    dto: ChatDto,
    emit: (e: AiStreamEvent) => void,
    started: number,
    hints: { intent?: string | null },
  ): Promise<ChatResult> {
    const box = new ProposalBox();
    const tools = this.toolsFor(userId, conversation, box);
    emit({ type: 'status', state: 'thinking' });
    const result = streamText({
      model: this.groq(this.modelId),
      system: this.systemPrompt(conversation, tools, {
        screen: dto.screen ?? null,
        intent: hints.intent ?? null,
        spoken: !!dto.voice,
      }),
      messages: [
        ...conversation.history,
        { role: 'user', content: dto.message },
      ],
      tools,
      stopWhen: isStepCount(MAX_STEPS),
      // The last round must answer in words, not call another tool.
      prepareStep: ({ stepNumber }) =>
        stepNumber >= MAX_STEPS - 1 ? { toolChoice: 'none' } : {},
      maxOutputTokens: MAX_OUTPUT_TOKENS,
      maxRetries: 0,
      abortSignal: AbortSignal.timeout(TIMEOUT_MS),
      providerOptions: this.modelId.startsWith('openai/gpt-oss')
        ? { groq: { reasoningEffort: 'low' } }
        : undefined,
      // Errors are handled below; the SDK's default would log provider text.
      onError: () => undefined,
    });

    let failure: unknown = null;
    let responding = false;
    for await (const part of result.fullStream) {
      if (part.type === 'tool-call') {
        responding = false;
        emit({
          type: 'status',
          state:
            part.toolName === 'propose_change'
              ? 'preparing_action'
              : 'retrieving',
        });
      } else if (part.type === 'text-delta' && part.text) {
        if (!responding) emit({ type: 'status', state: 'responding' });
        responding = true;
        emit({ type: 'delta', text: part.text });
      } else if (part.type === 'error') {
        failure ??= part.error;
      } else if (part.type === 'abort') {
        failure ??= Object.assign(new Error('aborted'), {
          name: 'TimeoutError',
        });
      }
    }
    if (failure) {
      // SDK errors are Errors (matched by name in ai-errors.ts); wrap anything else.
      throw failure instanceof Error
        ? failure
        : new Error('The model stream failed', { cause: failure });
    }

    const [rawText, steps, usage] = await Promise.all([
      result.text,
      result.steps,
      result.usage,
    ]);
    let text = rawText.trim();
    // A proposal with no words around it still needs saying.
    if (!text && box.proposal) {
      text = `${box.proposal.summary} Shall I go ahead?`;
    }
    if (!text) throw emptyResponse();

    const toolCalls = steps.flatMap((s) => s.toolCalls.map((c) => c.toolName));
    const ms = Date.now() - started;
    const metadata = {
      model: this.modelId,
      steps: steps.length,
      tools: toolCalls,
      inputTokens: usage.inputTokens ?? null,
      outputTokens: usage.outputTokens ?? null,
      ms,
    };
    const saved = await this.conversations.saveTurn(userId, conversation, {
      userMessage: dto.message,
      assistantMessage: text,
      metadata,
      proposal: box.proposal,
    });

    this.logger.log(
      `ai: chat answered conversation=${conversation.id} new=${conversation.isNew} org=${conversation.orgId ?? '-'} by=${userId} steps=${steps.length} tools=${toolCalls.join(',') || '-'} tokens=${usage.totalTokens ?? '?'} proposed=${box.proposal?.kind ?? '-'} ms=${ms}`,
    );
    this.events.record({
      action: 'AI_CHAT_COMPLETED',
      userId,
      organizationId: conversation.orgId ?? undefined,
      locationId: conversation.locationId ?? undefined,
      entityType: 'AI_CONVERSATION',
      entityId: conversation.id,
      source: 'AI',
      durationMs: ms,
      metadata: {
        model: this.modelId,
        steps: steps.length,
        toolCalls: toolCalls.length,
        tools: toolCalls,
        inputTokens: usage.inputTokens ?? null,
        outputTokens: usage.outputTokens ?? null,
        newConversation: conversation.isNew,
        proposed: box.proposal?.kind ?? null,
      },
    });
    return {
      conversationId: conversation.id,
      message: text,
      ...(saved.action ? { action: saved.action } : {}),
    };
  }

  /** The person's own "yes" or "no" to the pending change, typed or spoken. */
  private async answerPending(
    userId: string,
    conversation: PreparedConversation,
    actionId: string,
    reply: 'confirm' | 'cancel',
    userMessage: string,
    emit: (e: AiStreamEvent) => void,
  ): Promise<ChatResult> {
    await this.conversations.appendMessage(
      userId,
      conversation.id,
      conversation.access,
      {
        role: 'user',
        content: userMessage,
        actionId,
      },
    );
    if (reply === 'confirm') emit({ type: 'status', state: 'executing' });
    let result: ChatResult;
    try {
      const outcome =
        reply === 'confirm'
          ? await this.actions.confirm(userId, actionId)
          : await this.actions.cancel(userId, actionId);
      result = {
        conversationId: conversation.id,
        message:
          outcome.message?.content ??
          outcome.action.resultMessage ??
          'That change was already decided.',
        action: outcome.action,
      };
    } catch (e) {
      if (!(e instanceof HttpException) || e.getStatus() >= 500) throw e;
      // Expired or already running: say so in the conversation.
      const message =
        (e.getResponse() as { message?: string }).message ?? e.message;
      await this.conversations.appendMessage(
        userId,
        conversation.id,
        conversation.access,
        {
          role: 'assistant',
          content: message,
          actionId,
        },
      );
      result = { conversationId: conversation.id, message };
    }
    emit({ type: 'done', ...result });
    return result;
  }

  private toolsFor(
    userId: string,
    c: PreparedConversation,
    box: ProposalBox,
  ): ToolSet {
    const { access } = c;
    return this.tools.forChat(
      {
        userId,
        orgId: c.orgId,
        locationId: c.locationId,
        orgRole: access.orgRole,
        accessRole: access.accessRole,
        timezone: access.timezone,
      },
      box,
    );
  }

  private systemPrompt(
    c: PreparedConversation,
    tools: ToolSet,
    hints: { screen: string | null; intent: string | null; spoken: boolean },
  ) {
    const { access } = c;
    const today = dateKeyIn(new Date(), access.timezone);
    const thisMonday = addDays(today, -weekdayOf(today));
    return buildSystemPrompt({
      today: `${today} (${WEEKDAYS[weekdayOf(today)]}); this week is Mon ${thisMonday} to Sun ${addDays(thisMonday, 6)}, next week Mon ${addDays(thisMonday, 7)} to Sun ${addDays(thisMonday, 13)}`,
      timezone: access.timezone,
      organization: access.organization && {
        name: access.organization.name,
        type: access.organization.type,
      },
      location: access.location && { name: access.location.name },
      access: access.accessRole,
      tools: Object.keys(tools),
      pendingAction: c.pendingAction?.summary ?? null,
      screen: hints.screen,
      intent: hints.intent,
      industries: ORG_TYPES,
      spoken: hints.spoken,
    });
  }
}

function codeOf(e: HttpException): string | undefined {
  const body = e.getResponse();
  return typeof body === 'object' && body && 'code' in body
    ? String(body.code)
    : `HTTP_${e.getStatus()}`;
}
