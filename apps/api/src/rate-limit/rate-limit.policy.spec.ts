import { describe, expect, it } from '@jest/globals';
import {
  buildRateLimitKey,
  consumeMemoryBucket,
  createRateLimitDecision,
  disabledRateLimitDecision,
} from './rate-limit-memory';
import { resolveRateLimitPolicy } from './rate-limit.policy';

describe('resolveRateLimitPolicy', () => {
  it('classifies auth, abuse, redirect, API, and skipped routes', () => {
    expect(resolveRateLimitPolicy('POST', '/api/auth/sign-in/email')).toBe('auth');
    expect(resolveRateLimitPolicy('POST', '/v1/abuse-reports')).toBe('abuse');
    expect(resolveRateLimitPolicy('GET', '/v1/abuse-reports')).toBe('api');
    expect(resolveRateLimitPolicy('GET', '/r/abc1234')).toBe('redirect');
    expect(resolveRateLimitPolicy('HEAD', '/r/abc1234')).toBe('redirect');
    expect(resolveRateLimitPolicy('GET', '/v1/workspaces')).toBe('api');
    expect(resolveRateLimitPolicy('GET', '/v1/health')).toBeNull();
    expect(resolveRateLimitPolicy('GET', '/v1/health/ready')).toBeNull();
    expect(resolveRateLimitPolicy('GET', '/v1/metrics')).toBeNull();
    expect(resolveRateLimitPolicy('OPTIONS', '/v1/workspaces')).toBeNull();
    expect(resolveRateLimitPolicy('GET', '/docs')).toBeNull();
  });
});

describe('rate-limit helpers', () => {
  it('hashes identifiers out of Redis keys', () => {
    const key = buildRateLimitKey('api', '203.0.113.10');

    expect(key).not.toContain('203.0.113.10');
    expect(key).toBe(buildRateLimitKey('api', '203.0.113.10'));
    expect(key).not.toBe(buildRateLimitKey('auth', '203.0.113.10'));
  });

  it('enforces a fixed window in the memory fallback store', () => {
    const store = new Map();
    const now = 1_000;

    expect(consumeMemoryBucket(store, 'bucket', 60_000, now)).toEqual({
      count: 1,
      ttlMs: 60_000,
    });
    expect(consumeMemoryBucket(store, 'bucket', 60_000, now + 1_000)).toEqual({
      count: 2,
      ttlMs: 59_000,
    });
    expect(consumeMemoryBucket(store, 'bucket', 60_000, now + 60_001)).toEqual({
      count: 1,
      ttlMs: 60_000,
    });
  });

  it('builds allow and deny decisions with retry metadata', () => {
    const allowed = createRateLimitDecision('api', 2, 2, 59_000, true, 1_000);

    expect(allowed.allowed).toBe(true);
    expect(allowed.remaining).toBe(0);
    expect(allowed.retryAfterSeconds).toBe(59);

    const denied = createRateLimitDecision('api', 2, 3, 1_500, true, 1_000);

    expect(denied.allowed).toBe(false);
    expect(denied.remaining).toBe(0);
    expect(denied.retryAfterSeconds).toBe(2);
    expect(denied.resetAtSeconds).toBe(3);

    const disabled = disabledRateLimitDecision('api', 10, 60, 1_000);

    expect(disabled.allowed).toBe(true);
    expect(disabled.enabled).toBe(false);
    expect(disabled.retryAfterSeconds).toBe(0);
    expect(disabled.resetAtSeconds).toBe(61);
  });
});
