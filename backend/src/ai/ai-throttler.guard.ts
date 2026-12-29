import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { AuthedRequest } from '../auth/authed-request';

/** AI_RATE_LIMIT_PER_MINUTE chats per person (not per IP), set in AiModule. */
@Injectable()
export class AiThrottlerGuard extends ThrottlerGuard {
  protected getTracker(req: AuthedRequest): Promise<string> {
    if (!req.user?.id) throw new UnauthorizedException();
    return Promise.resolve(req.user.id);
  }
}
