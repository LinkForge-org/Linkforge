import { createHash } from 'node:crypto';
import type { RateLimitDecision, RateLimitPolicy } from './rate-limit.policy';

export interface RateLimitBucket {
  count: number;
  resetAtMs: number;
}

export interface MemoryConsumeResult {
  count: number;
  ttlMs: number;
}

const MAX_TRACKED_KEYS = 10000;

export function buildRateLimitKey(policy: RateLimitPolicy, identifier: string): string {
  const digest = createHash('sha256').update(identifier).digest('hex').slice(0, 40);

  return `linkforge:ratelimit:v1:${policy}:${digest}`;
}

export function createRateLimitDecision(
  policy: RateLimitPolicy,
  limit: number,
  count: number,
  ttlMs: number,
  enabled = true,
  nowMs = Date.now(),
): RateLimitDecision {
  const safeTtlMs = Math.max(1, Math.ceil(ttlMs));

  return {
    policy,
    allowed: count <= limit,
    limit,
    remaining: Math.max(0, limit - count),
    resetAtSeconds: Math.ceil((nowMs + safeTtlMs) / 1000),
    retryAfterSeconds: Math.max(1, Math.ceil(safeTtlMs / 1000)),
    enabled,
  };
}

export function disabledRateLimitDecision(
  policy: RateLimitPolicy,
  limit: number,
  windowSeconds: number,
  nowMs = Date.now(),
): RateLimitDecision {
  return {
    policy,
    allowed: true,
    limit,
    remaining: limit,
    resetAtSeconds: Math.ceil(nowMs / 1000) + windowSeconds,
    retryAfterSeconds: 0,
    enabled: false,
  };
}

export function consumeMemoryBucket(
  store: Map<string, RateLimitBucket>,
  key: string,
  windowMs: number,
  nowMs: number,
): MemoryConsumeResult {
  if (store.size > MAX_TRACKED_KEYS) {
    for (const [storedKey, bucket] of store) {
      if (bucket.resetAtMs <= nowMs) {
        store.delete(storedKey);
      }
    }
  }

  const current = store.get(key);

  if (!current || current.resetAtMs <= nowMs) {
    store.set(key, { count: 1, resetAtMs: nowMs + windowMs });

    return { count: 1, ttlMs: windowMs };
  }

  current.count += 1;

  return { count: current.count, ttlMs: current.resetAtMs - nowMs };
}
