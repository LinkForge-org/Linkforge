import { GoneException, HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { RedirectCacheService } from './redirect-cache.service';
import { isRedirectableShortCode, normalizeRedirectHost } from './redirect-host';
import { RedirectsRepository } from './redirects.repository';
import type { CachedRedirect, RedirectRecord, RedirectTarget } from './redirect.types';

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
  constructor(
    private readonly repository: RedirectsRepository,
    private readonly cache: RedirectCacheService,
  ) {}

  async resolve(hostHeader: string | undefined, shortCode: string): Promise<RedirectTarget> {
    const hostname = normalizeRedirectHost(hostHeader);

    if (!hostname || !isRedirectableShortCode(shortCode)) {
      throw this.notFound();
    }

    const cached = await this.cache.get(hostname, shortCode);

    if (cached) {
      return this.resolveCached(hostname, shortCode, cached);
    }

    return this.resolveFromDatabase(hostname, shortCode);
  }

  private async resolveCached(
    hostname: string,
    shortCode: string,
    cached: CachedRedirect,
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

      return this.target(destinationUrl);
    }

    return this.target(cached.destinationUrl);
  }

  private async resolveFromDatabase(hostname: string, shortCode: string): Promise<RedirectTarget> {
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

      return this.target(destinationUrl);
    }

    await this.cache.set(hostname, shortCode, record);

    return this.target(record.destinationUrl);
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
