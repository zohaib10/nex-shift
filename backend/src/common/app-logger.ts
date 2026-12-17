import { ConsoleLogger, type LogLevel } from '@nestjs/common';
import { currentRequest } from './request-context';

/**
 * Nest's console logger, plus the current request's id on every line written
 * during a request: a `requestId` field in production's JSON lines, and a
 * short `[req 1a2b3c4d]` tag locally. Lines outside a request are unchanged.
 */
export class AppLogger extends ConsoleLogger {
  protected getJsonLogObject(
    message: unknown,
    options: {
      context: string;
      logLevel: LogLevel;
      writeStreamType?: 'stdout' | 'stderr';
      errorStack?: unknown;
    },
  ) {
    const line = super.getJsonLogObject(message, options);
    const req = currentRequest();
    return req ? { ...line, requestId: req.requestId } : line;
  }

  protected formatContext(context: string): string {
    const req = currentRequest();
    const tag = req ? `[req ${req.requestId.slice(0, 8)}] ` : '';
    return super.formatContext(context) + tag;
  }
}
