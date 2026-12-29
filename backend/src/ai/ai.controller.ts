import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { User } from '@prisma/client';
import type { Response } from 'express';
import { CurrentUser } from '../auth/auth.decorators';
import { AiActionsService } from './actions/ai-actions.service';
import { AiConversationService } from './ai-conversation.service';
import { toAiHttpException } from './ai-errors';
import { AiThrottlerGuard } from './ai-throttler.guard';
import { AiTipsService } from './ai-tips.service';
import {
  aiEnabled,
  AiService,
  assertAiEnabled,
  type AiStreamEvent,
} from './ai.service';
import { ChatDto } from './dto/chat.dto';
import {
  ListConversationsQueryDto,
  MessagesQueryDto,
  ScopeQueryDto,
} from './dto/scope-query.dto';

/**
 * The assistant, for the web and phone apps. Ownership of conversations and
 * actions, and access to their scope, are checked in the services on every
 * call. The per-person rate limit covers every route here.
 */
@Controller('ai')
@UseGuards(AiThrottlerGuard)
export class AiController {
  constructor(
    private readonly ai: AiService,
    private readonly conversations: AiConversationService,
    private readonly actions: AiActionsService,
    private readonly tipsService: AiTipsService,
  ) {}

  /** Whether the apps should show the assistant at all. */
  @Get('status')
  status() {
    return { enabled: aiEnabled() };
  }

  @Post('chat')
  @HttpCode(HttpStatus.OK)
  chat(@CurrentUser() user: User, @Body() dto: ChatDto) {
    return this.ai.chat(user.id, dto, undefined, {
      intent: user.niaOnboarding,
    });
  }

  /**
   * The same chat, streamed as newline-delimited JSON (AiStreamEvent). Errors
   * before the first event are ordinary HTTP errors; later ones are an
   * `error` event. A client that disconnects doesn't stop the answer: it's
   * still saved, and changes only ever run on confirm, so nothing repeats.
   */
  @Post('chat/stream')
  async stream(
    @CurrentUser() user: User,
    @Body() dto: ChatDto,
    @Res() res: Response,
  ) {
    let started = false;
    const write = (e: AiStreamEvent) => {
      if (!started) {
        started = true;
        res.status(200);
        res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('X-Accel-Buffering', 'no');
        res.flushHeaders();
      }
      if (!res.writableEnded && !res.destroyed)
        res.write(`${JSON.stringify(e)}\n`);
    };
    try {
      await this.ai.chat(user.id, dto, write, { intent: user.niaOnboarding });
    } catch (e) {
      if (!started) {
        const ex =
          e instanceof HttpException ? e : toAiHttpException(e).exception;
        res.status(ex.getStatus()).json(ex.getResponse());
        return;
      }
      const body = toAiHttpException(e).exception.getResponse() as {
        code?: string;
        message?: string;
      };
      write({
        type: 'error',
        code: body.code ?? 'AI_ERROR',
        message: body.message ?? 'Something went wrong with the assistant.',
      });
    }
    if (!res.writableEnded) res.end();
  }

  @Get('conversations')
  list(@CurrentUser() user: User, @Query() q: ListConversationsQueryDto) {
    return this.conversations.list(
      user.id,
      { orgId: q.orgId, locationId: q.locationId },
      { cursor: q.cursor, limit: q.limit },
    );
  }

  @Get('conversations/:id/messages')
  messages(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: MessagesQueryDto,
  ) {
    return this.conversations.messages(user.id, id, q);
  }

  @Delete('conversations/:id')
  remove(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.conversations.remove(user.id, id);
  }

  @Post('actions/:id/confirm')
  @HttpCode(HttpStatus.OK)
  confirm(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    assertAiEnabled();
    return this.actions.confirm(user.id, id);
  }

  @Post('actions/:id/cancel')
  @HttpCode(HttpStatus.OK)
  cancel(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.actions.cancel(user.id, id);
  }

  /** The setup guide and suggestions for a scope: rules over the data, no model call. */
  @Get('tips')
  tips(@CurrentUser() user: User, @Query() q: ScopeQueryDto) {
    return this.tipsService.tips(user.id, q);
  }
}
