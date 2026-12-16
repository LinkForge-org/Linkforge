import type { NextFunction, Request, Response } from 'express';
import { getClientIp } from '../common/client-ip';
import {
  resolveRateLimitPolicy,
  type ExpressRateLimitPolicy,
  type RateLimitDecision,
} from './rate-limit.policy';

export function applyRateLimitHeaders(response: Response, decision: RateLimitDecision): void {
  if (!decision.enabled) {
    return;
  }

  response.setHeader('RateLimit-Limit', String(decision.limit));
  response.setHeader('RateLimit-Remaining', String(decision.remaining));
  response.setHeader('RateLimit-Reset', String(decision.resetAtSeconds));
}

export function applyRetryAfterHeader(response: Response, decision: RateLimitDecision): void {
  if (decision.enabled && !decision.allowed) {
    response.setHeader('Retry-After', String(decision.retryAfterSeconds));
  }
}

export type RateLimitConsumer = (
  policy: ExpressRateLimitPolicy,
  identifier: string,
) => Promise<RateLimitDecision>;

export function createRateLimitMiddleware(consume: RateLimitConsumer) {
  return (request: Request, response: Response, next: NextFunction): void => {
    const policy = resolveRateLimitPolicy(request.method, request.path);

    if (!policy) {
      next();
      return;
    }

    consume(policy, getClientIp(request))
      .then((decision) => {
        applyRateLimitHeaders(response, decision);

        if (!decision.allowed) {
          applyRetryAfterHeader(response, decision);
          const requestId = (request as Request & { requestId?: string }).requestId;

          response.status(429).json({
            error: {
              code: 'RATE_LIMITED',
              message: 'Too many requests. Wait a moment and try again.',
              details: {
                policy: decision.policy,
                retryAfterSeconds: decision.retryAfterSeconds,
              },
              ...(requestId ? { requestId } : {}),
            },
          });
          return;
        }

        next();
      })
      .catch(next);
  };
}
