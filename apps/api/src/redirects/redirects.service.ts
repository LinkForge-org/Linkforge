import { randomUUID } from 'node:crypto';
import { GoneException, HttpStatus, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { ClickEventJob } from '@linkforge/contracts';
import { AnalyticsQueueService } from '../analytics/analytics.queue';
import { extractReferrerHost, isLikelyBot } from './click-context';
import { RedirectCacheService } from './redirect-cache.service';
import { isRedirectableShortCode, normalizeRedirectHost } from './redirect-host';
import { RedirectsRepository } from './redirects.repository';
import type {
  CachedRedirect,
  RedirectRecord,
  RedirectRequestContext,
  RedirectTarget,
} from './redirect.types';

type TrackableRedirect = Pick<CachedRedirect, 'linkId' | 'workspaceId' | 'trackAnalytics'>;

function isExpired(expiresAt: string | Date | null, now: Date): boolean {
  if (expiresAt === null) {
    return false;
  }

  const value = expiresAt instanceof Date ? expiresAt : new Date(expiresAt);

  return value.getTime() <= now.getTime();
}

function isAvailable(record: RedirectRecord, now: Date): boolean {
  return (
    record.status === 'active' && !isExpired(record.expiresAt, now) && !record.passwordProtected
  );
}

@Injectable()
export class RedirectsService {
  private readonly logger = new Logger(RedirectsService.name);

  constructor(
    private readonly repository: RedirectsRepository,
    private readonly cache: RedirectCacheService,
    private readonly analyticsQueue: AnalyticsQueueService,
  ) {}

  async resolve(
    hostHeader: string | undefined,
    shortCode: string,
    context: RedirectRequestContext = {},
  ): Promise<RedirectTarget> {
    const hostname = normalizeRedirectHost(hostHeader);

    if (!hostname || !isRedirectableShortCode(shortCode)) {
      throw this.notFound();
    }

    const cached = await this.cache.get(hostname, shortCode);

    if (cached) {
      return this.resolveCached(hostname, shortCode, cached, context);
    }

    return this.resolveFromDatabase(hostname, shortCode, context);
  }

  private async resolveCached(
    hostname: string,
    shortCode: string,
    cached: CachedRedirect,
    context: RedirectRequestContext,
  ): Promise<RedirectTarget> {
    const now = new Date();
    const expired = isExpired(cached.expiresAt, now);

    if (cached.status !== 'active' || expired || cached.passwordProtected) {
      await this.cache.invalidate(hostname, shortCode);

      throw this.unavailable();
    }

    if (cached.maxClicks !== null) {
      const destinationUrl = await this.repository.claimLimitedClick(cached.linkId, now);

      if (!destinationUrl) {
        await this.cache.invalidate(hostname, shortCode);

        throw this.unavailable();
      }

      this.trackClick(cached, context, false);

      return this.target(destinationUrl);
    }

    this.trackClick(cached, context, true);

    return this.target(cached.destinationUrl);
  }

  private async resolveFromDatabase(
    hostname: string,
    shortCode: string,
    context: RedirectRequestContext,
  ): Promise<RedirectTarget> {
    const now = new Date();
    const record = await this.repository.findLink(hostname, shortCode);

    if (!record) {
      throw this.notFound();
    }

    if (!isAvailable(record, now)) {
      throw this.unavailable();
    }

    if (record.maxClicks !== null) {
      const destinationUrl = await this.repository.claimLimitedClick(record.id, now);

      if (!destinationUrl) {
        await this.cache.invalidate(hostname, shortCode);

        throw this.unavailable();
      }

      await this.cache.set(hostname, shortCode, {
        ...record,
        destinationUrl,
      });
      this.trackClick(record, context, false);

      return this.target(destinationUrl);
    }

    await this.cache.set(hostname, shortCode, record);
    this.trackClick(record, context, true);

    return this.target(record.destinationUrl);
  }

  private trackClick(
    record: RedirectRecord | TrackableRedirect,
    context: RedirectRequestContext,
    incrementLinkCount: boolean,
  ): void {
    if (!record.trackAnalytics) {
      return;
    }

    const linkId = 'linkId' in record ? record.linkId : record.id;
    const job: ClickEventJob = {
      eventId: randomUUID(),
      linkId,
      workspaceId: record.workspaceId,
      occurredAt: new Date().toISOString(),
      referrerHost: extractReferrerHost(context.referrer),
      isBot: isLikelyBot(context.userAgent),
      incrementLinkCount,
    };

    void this.analyticsQueue.enqueue(job).catch((error: unknown) => {
      this.logger.warn(
        JSON.stringify({
          event: 'analytics.click.enqueue_failed',
          linkId,
          eventId: job.eventId,
          error: error instanceof Error ? error.message : 'unknown queue error',
        }),
      );
    });
  }

  private target(destinationUrl: string): RedirectTarget {
    return {
      url: destinationUrl,
      statusCode: HttpStatus.FOUND,
    };
  }

  private notFound(): NotFoundException {
    return new NotFoundException({
      code: 'LINK_NOT_FOUND',
      message: 'Link not found',
    });
  }

  private unavailable(): GoneException {
    return new GoneException({
      code: 'LINK_UNAVAILABLE',
      message: 'This link is no longer available',
    });
  }
}
