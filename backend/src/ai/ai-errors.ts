import {
  BadGatewayException,
  GatewayTimeoutException,
  HttpException,
  InternalServerErrorException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { CONVERSATION_GONE } from './ai-conversation.service';

/** Why a chat failed, for logs and the response's `code`. */
export type AiFailure =
  | 'provider_rate_limited'
  | 'provider_unavailable'
  | 'provider_rejected'
  | 'timeout'
  | 'invalid_response'
  | 'empty_response'
  | 'conversation_gone'
  | 'database'
  | 'unknown';

const MESSAGES = {
  busy: 'The assistant is busy right now. Please try again in a minute.',
  unavailable:
    'The assistant is unavailable right now. Please try again later.',
  timeout: 'The assistant took too long to answer. Please try again.',
  invalid:
    'The assistant couldn’t put an answer together. Try asking another way.',
  unknown: 'Something went wrong with the assistant. Please try again.',
};

/**
 * AI SDK errors are told apart by `name` ("AI_APICallError"), the SDK's own
 * public marker. Matching names rather than importing the classes keeps this
 * file loadable without the SDK, which is ESM-only and can't run under Jest.
 */
const sdkError = (e: unknown, name: string) =>
  typeof e === 'object' &&
  e !== null &&
  (e as { name?: unknown }).name === `AI_${name}`;

const INVALID_RESPONSE_ERRORS = [
  'InvalidResponseDataError',
  'TypeValidationError',
  'JSONParseError',
  'NoSuchToolError',
  'InvalidToolInputError',
  'ToolCallRepairError',
  'EmptyResponseBodyError',
];

/** An answer with no text, after any tool calls. */
export function emptyResponse() {
  return new BadGatewayException({
    code: 'AI_EMPTY_RESPONSE',
    message: MESSAGES.invalid,
  });
}

/**
 * A failed chat as a safe HTTP error: a message a person can act on and a
 * code the apps can switch on, never the provider's message, the prompt,
 * the model or a stack. Our own HttpExceptions (access, validation) pass
 * through unchanged.
 */
export function toAiHttpException(e: unknown): {
  exception: HttpException;
  failure: AiFailure | null;
} {
  if (e instanceof HttpException) {
    const failure =
      (e.getResponse() as { code?: string }).code === 'AI_EMPTY_RESPONSE'
        ? 'empty_response'
        : null;
    return { exception: e, failure };
  }
  if (sdkError(e, 'RetryError')) {
    const last = (e as { lastError?: unknown }).lastError;
    if (last !== undefined) return toAiHttpException(last);
  }
  if (isTimeout(e)) {
    return {
      exception: new GatewayTimeoutException({
        code: 'AI_TIMEOUT',
        message: MESSAGES.timeout,
      }),
      failure: 'timeout',
    };
  }
  if (sdkError(e, 'APICallError')) {
    const status = (e as { statusCode?: number }).statusCode ?? 0;
    if (status === 429) {
      return {
        exception: new ServiceUnavailableException({
          code: 'AI_BUSY',
          message: MESSAGES.busy,
        }),
        failure: 'provider_rate_limited',
      };
    }
    // Groq answers 400 when the model writes a malformed tool call.
    if (status === 400 || status === 422) {
      return {
        exception: new BadGatewayException({
          code: 'AI_INVALID_RESPONSE',
          message: MESSAGES.invalid,
        }),
        failure: 'invalid_response',
      };
    }
    return {
      exception: new ServiceUnavailableException({
        code: 'AI_UNAVAILABLE',
        message: MESSAGES.unavailable,
      }),
      // 401/403/404: our key or model setting is wrong, not an outage.
      failure:
        status >= 400 && status < 500
          ? 'provider_rejected'
          : 'provider_unavailable',
    };
  }
  if (
    sdkError(e, 'NoContentGeneratedError') ||
    sdkError(e, 'NoOutputGeneratedError')
  ) {
    return { exception: emptyResponse(), failure: 'empty_response' };
  }
  if (INVALID_RESPONSE_ERRORS.some((name) => sdkError(e, name))) {
    return {
      exception: new BadGatewayException({
        code: 'AI_INVALID_RESPONSE',
        message: MESSAGES.invalid,
      }),
      failure: 'invalid_response',
    };
  }
  if (e instanceof Prisma.PrismaClientKnownRequestError) {
    // The conversation, or its organization or location, was deleted mid-chat.
    if (e.code === 'P2003' || e.code === 'P2025') {
      return {
        exception: new NotFoundException(CONVERSATION_GONE),
        failure: 'conversation_gone',
      };
    }
    return { exception: unknown(), failure: 'database' };
  }
  if (
    e instanceof Prisma.PrismaClientUnknownRequestError ||
    e instanceof Prisma.PrismaClientInitializationError ||
    e instanceof Prisma.PrismaClientRustPanicError
  ) {
    return { exception: unknown(), failure: 'database' };
  }
  return { exception: unknown(), failure: 'unknown' };
}

function unknown() {
  return new InternalServerErrorException({
    code: 'AI_ERROR',
    message: MESSAGES.unknown,
  });
}

/** AbortSignal.timeout rejects with a TimeoutError, sometimes wrapped. */
function isTimeout(e: unknown): boolean {
  for (let cur = e, depth = 0; cur && depth < 3; depth++) {
    const name = (cur as { name?: unknown }).name;
    if (name === 'TimeoutError' || name === 'AbortError') return true;
    cur = (cur as { cause?: unknown }).cause;
  }
  return false;
}
