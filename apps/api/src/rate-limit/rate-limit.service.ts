import { Injectable, Logger, type OnApplicationShutdown, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import {
  buildRateLimitKey,
  consumeMemoryBucket,
  createRateLimitDecision,
  disabledRateLimitDecision,
  type RateLimitBucket,
} from './rate-limit-memory';
import type { RateLimitDecision, RateLimitPolicy } from './rate-limit.policy';

interface RateLimitSetting {
  limit: number;
  windowSeconds: number;
}

interface PolicySettings {
  auth: RateLimitSetting;
  api: RateLimitSetting;
  redirect: RateLimitSetting;
  abuse: RateLimitSetting;
  linkCreate: RateLimitSetting;
  memberInvite: RateLimitSetting;
}

const FIXED_WINDOW_SCRIPT = `
local current = redis.call('INCR', KEYS[1])
if current == 1 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
end
local ttl = redis.call('PTTL', KEYS[1])
return { current, ttl }
`;

@Injectable()
export class RateLimitService implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(RateLimitService.name);
  private readonly enabled: boolean;
  private readonly policies: PolicySettings;
  private readonly redis: Redis;
  private readonly fallbackStore = new Map<string, RateLimitBucket>();
  private lastFallbackLogAt = 0;

  constructor(config: ConfigService) {
    this.enabled = config.getOrThrow<boolean>('RATE_LIMIT_ENABLED');
    this.policies = {
      auth: {
        limit: config.getOrThrow<number>('RATE_LIMIT_AUTH_PER_MINUTE'),
        windowSeconds: 60,
      },
      api: {
        limit: config.getOrThrow<number>('RATE_LIMIT_API_PER_MINUTE'),
        windowSeconds: 60,
      },
      redirect: {
        limit: config.getOrThrow<number>('RATE_LIMIT_REDIRECT_PER_MINUTE'),
        windowSeconds: 60,
      },
      abuse: {
        limit: config.getOrThrow<number>('RATE_LIMIT_ABUSE_PER_10_MINUTES'),
        windowSeconds: 600,
      },
      linkCreate: {
        limit: config.getOrThrow<number>('RATE_LIMIT_LINK_CREATE_PER_MINUTE'),
        windowSeconds: 60,
      },
      memberInvite: {
        limit: config.getOrThrow<number>('RATE_LIMIT_INVITE_PER_10_MINUTES'),
        windowSeconds: 600,
      },
    };
    this.redis = new Redis(config.getOrThrow<string>('REDIS_URL'), {
      lazyConnect: true,
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
      connectTimeout: 2000,
      retryStrategy: (attempt) => Math.min(attempt * 250, 5000),
    });
    this.redis.on('error', (error: Error) => {
      this.logFallback(error);
    });
  }

  onModuleInit(): void {
    if (!this.enabled) {
      return;
    }

    void this.redis.connect().catch((error: unknown) => {
      this.logFallback(error);
    });
  }

  async consume(policy: RateLimitPolicy, identifier: string): Promise<RateLimitDecision> {
    const setting = this.policies[policy];
    const key = buildRateLimitKey(policy, identifier);
    const windowMs = setting.windowSeconds * 1000;

    if (!this.enabled) {
      return disabledRateLimitDecision(policy, setting.limit, setting.windowSeconds);
    }

    try {
      const raw = (await this.redis.eval(FIXED_WINDOW_SCRIPT, 1, key, String(windowMs))) as unknown;

      if (!Array.isArray(raw) || raw.length < 2) {
        throw new Error('Unexpected rate-limit script response');
      }

      const count = Number(raw[0]);
      const ttlMs = Number(raw[1]);

      if (!Number.isFinite(count) || !Number.isFinite(ttlMs)) {
        throw new Error('Invalid rate-limit script response');
      }

      return createRateLimitDecision(policy, setting.limit, count, ttlMs > 0 ? ttlMs : windowMs);
    } catch (error) {
      this.logFallback(error);

      const nowMs = Date.now();
      const result = consumeMemoryBucket(this.fallbackStore, key, windowMs, nowMs);

      return createRateLimitDecision(
        policy,
        setting.limit,
        result.count,
        result.ttlMs,
        true,
        nowMs,
      );
    }
  }

  async onApplicationShutdown(): Promise<void> {
    if (this.redis.status === 'ready') {
      await this.redis.quit();
      return;
    }

    this.redis.disconnect();
  }

  private logFallback(error: unknown): void {
    const now = Date.now();

    if (now - this.lastFallbackLogAt < 60000) {
      return;
    }

    this.lastFallbackLogAt = now;
    this.logger.warn(
      JSON.stringify({
        event: 'rate_limit.redis_unavailable',
        fallback: 'in_memory',
        error: error instanceof Error ? error.message : 'unknown redis error',
      }),
    );
  }
}
