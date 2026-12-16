import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LINK_STATUSES } from '@linkforge/shared';
import { z } from 'zod';
import { RedirectRedisService } from './redirect-redis.service';
import type { CachedRedirect, RedirectRecord } from './redirect.types';

const cachedRedirectSchema = z.object({
  linkId: z.uuid(),
  workspaceId: z.uuid(),
  destinationUrl: z.url(),
  status: z.enum(LINK_STATUSES),
  expiresAt: z.iso.datetime({ offset: true }).nullable(),
  maxClicks: z.number().int().positive().nullable(),
  passwordProtected: z.boolean(),
  trackAnalytics: z.boolean(),
});

@Injectable()
export class RedirectCacheService {
  private readonly logger = new Logger(RedirectCacheService.name);
  private readonly ttlSeconds: number;

  constructor(
    private readonly redis: RedirectRedisService,
    config: ConfigService,
  ) {
    this.ttlSeconds = config.getOrThrow<number>('REDIRECT_CACHE_TTL_SECONDS');
  }

  async get(hostname: string, shortCode: string): Promise<CachedRedirect | null> {
    const key = this.key(hostname, shortCode);
    const raw = await this.redis.get(key);

    if (!raw) {
      return null;
    }

    try {
      return cachedRedirectSchema.parse(JSON.parse(raw));
    } catch {
      this.logger.warn(
        JSON.stringify({
          event: 'redirect.cache.invalid_entry',
          hostname,
          shortCode,
        }),
      );
      await this.redis.del(key);
      return null;
    }
  }

  async set(hostname: string, shortCode: string, record: RedirectRecord): Promise<void> {
    const value: CachedRedirect = {
      linkId: record.id,
      workspaceId: record.workspaceId,
      destinationUrl: record.destinationUrl,
      status: record.status,
      expiresAt: record.expiresAt?.toISOString() ?? null,
      maxClicks: record.maxClicks,
      passwordProtected: record.passwordProtected,
      trackAnalytics: record.trackAnalytics,
    };

    await this.redis.set(this.key(hostname, shortCode), JSON.stringify(value), this.ttlSeconds);
  }

  async invalidate(hostname: string, shortCode: string): Promise<void> {
    await this.redis.del(this.key(hostname, shortCode));
  }

  private key(hostname: string, shortCode: string): string {
    return `linkforge:redirect:v2:${hostname}:${shortCode}`;
  }
}
