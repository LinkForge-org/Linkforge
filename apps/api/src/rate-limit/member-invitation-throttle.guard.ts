import {
  HttpException,
  HttpStatus,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import type { Response } from 'express';
import type { AuthenticatedRequest } from '../auth/auth.types';
import { applyRateLimitHeaders, applyRetryAfterHeader } from './rate-limit.middleware';
import { RateLimitService } from './rate-limit.service';

@Injectable()
export class MemberInvitationThrottleGuard implements CanActivate {
  constructor(private readonly rateLimit: RateLimitService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();

    if (!request.authContext) {
      return true;
    }

    const response = context.switchToHttp().getResponse<Response>();
    const decision = await this.rateLimit.consume('memberInvite', request.authContext.user.id);

    applyRateLimitHeaders(response, decision);

    if (!decision.allowed) {
      applyRetryAfterHeader(response, decision);
      throw new HttpException(
        {
          code: 'RATE_LIMITED',
          message: 'Too many workspace invitations sent. Wait a moment and try again.',
          details: {
            policy: decision.policy,
            retryAfterSeconds: decision.retryAfterSeconds,
          },
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    return true;
  }
}
