import { GoneException, HttpException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, jest } from '@jest/globals';
import type { RedirectCacheService } from './redirect-cache.service';
import type { CachedRedirect, RedirectRecord } from './redirect.types';
import type { RedirectsRepository } from './redirects.repository';
import { RedirectsService } from './redirects.service';

const linkId = '11111111-1111-4111-8111-111111111111';

function record(overrides: Partial<RedirectRecord> = {}): RedirectRecord {
  return {
    id: linkId,
    destinationUrl: 'https://example.com/destination',
    status: 'active',
    expiresAt: null,
    maxClicks: null,
    passwordProtected: false,
    ...overrides,
  };
}

function cached(overrides: Partial<CachedRedirect> = {}): CachedRedirect {
  return {
    linkId,
    destinationUrl: 'https://example.com/cached',
    status: 'active',
    expiresAt: null,
    maxClicks: null,
    passwordProtected: false,
    ...overrides,
  };
}

function createHarness() {
  const findLink = jest.fn<RedirectsRepository['findLink']>();
  const claimLimitedClick = jest.fn<RedirectsRepository['claimLimitedClick']>();
  const cacheGet = jest.fn<RedirectCacheService['get']>();
  const cacheSet = jest.fn<RedirectCacheService['set']>();
  const cacheInvalidate = jest.fn<RedirectCacheService['invalidate']>();
  const service = new RedirectsService(
    { findLink, claimLimitedClick } as unknown as RedirectsRepository,
    {
      get: cacheGet,
      set: cacheSet,
      invalidate: cacheInvalidate,
    } as unknown as RedirectCacheService,
  );

  return {
    service,
    findLink,
    claimLimitedClick,
    cacheGet,
    cacheSet,
    cacheInvalidate,
  };
}

function responseCode(error: unknown): string | undefined {
  if (!(error instanceof HttpException)) {
    return undefined;
  }

  const response = error.getResponse();

  return typeof response === 'object' && response !== null && 'code' in response
    ? String(response.code)
    : undefined;
}

describe('RedirectsService.resolve', () => {
  it('rejects invalid hosts and reserved codes without touching storage', async () => {
    const harness = createHarness();

    await expect(harness.service.resolve(undefined, 'validcode')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(harness.service.resolve('localhost:4000', 'API')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(harness.cacheGet).not.toHaveBeenCalled();
    expect(harness.findLink).not.toHaveBeenCalled();
  });

  it('returns not found for an unknown link', async () => {
    const harness = createHarness();
    harness.cacheGet.mockResolvedValue(null);
    harness.findLink.mockResolvedValue(null);

    await expect(harness.service.resolve('localhost:4000', 'missinglink')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('redirects a cached unlimited link without a database read', async () => {
    const harness = createHarness();
    harness.cacheGet.mockResolvedValue(cached());

    await expect(harness.service.resolve('localhost:4000', 'cachedlink')).resolves.toEqual({
      url: 'https://example.com/cached',
      statusCode: 302,
    });
    expect(harness.findLink).not.toHaveBeenCalled();
    expect(harness.claimLimitedClick).not.toHaveBeenCalled();
  });

  it('rejects cached links that have expired and clears the cache entry', async () => {
    const harness = createHarness();
    harness.cacheGet.mockResolvedValue(
      cached({ expiresAt: new Date(Date.now() - 1000).toISOString() }),
    );

    await expect(harness.service.resolve('localhost:4000', 'expiredlink')).rejects.toBeInstanceOf(
      GoneException,
    );
    expect(harness.cacheInvalidate).toHaveBeenCalledWith('localhost', 'expiredlink');
  });

  it('enforces cached click limits with the current database destination', async () => {
    const harness = createHarness();
    harness.cacheGet.mockResolvedValue(cached({ maxClicks: 3 }));
    harness.claimLimitedClick.mockResolvedValue('https://example.com/fresh');

    await expect(harness.service.resolve('localhost:4000', 'limitedlink')).resolves.toEqual({
      url: 'https://example.com/fresh',
      statusCode: 302,
    });
    expect(harness.findLink).not.toHaveBeenCalled();
    expect(harness.claimLimitedClick).toHaveBeenCalledWith(linkId, expect.any(Date));
  });

  it('returns gone when a cached click limit is exhausted', async () => {
    const harness = createHarness();
    harness.cacheGet.mockResolvedValue(cached({ maxClicks: 1 }));
    harness.claimLimitedClick.mockResolvedValue(null);

    try {
      await harness.service.resolve('localhost:4000', 'limitedlink');
      throw new Error('Expected resolution to fail');
    } catch (error) {
      expect(error).toBeInstanceOf(GoneException);
      expect(responseCode(error)).toBe('LINK_UNAVAILABLE');
    }

    expect(harness.cacheInvalidate).toHaveBeenCalledWith('localhost', 'limitedlink');
  });

  it('loads, caches and redirects an active unlimited link from the database', async () => {
    const harness = createHarness();
    const activeRecord = record();
    harness.cacheGet.mockResolvedValue(null);
    harness.findLink.mockResolvedValue(activeRecord);

    await expect(harness.service.resolve('localhost:4000', 'dblink')).resolves.toEqual({
      url: 'https://example.com/destination',
      statusCode: 302,
    });
    expect(harness.findLink).toHaveBeenCalledWith('localhost', 'dblink');
    expect(harness.cacheSet).toHaveBeenCalledWith('localhost', 'dblink', activeRecord);
    expect(harness.claimLimitedClick).not.toHaveBeenCalled();
  });

  it('claims a click from the database for limited links', async () => {
    const harness = createHarness();
    harness.cacheGet.mockResolvedValue(null);
    harness.findLink.mockResolvedValue(record({ maxClicks: 2 }));
    harness.claimLimitedClick.mockResolvedValue('https://example.com/claimed');

    await expect(harness.service.resolve('localhost:4000', 'dblink')).resolves.toEqual({
      url: 'https://example.com/claimed',
      statusCode: 302,
    });
    expect(harness.cacheSet).toHaveBeenCalledWith(
      'localhost',
      'dblink',
      expect.objectContaining({
        destinationUrl: 'https://example.com/claimed',
        maxClicks: 2,
      }),
    );
  });

  it.each<[string, Partial<RedirectRecord>]>([
    ['paused', { status: 'paused' }],
    ['disabled', { status: 'disabled' }],
    ['expired', { expiresAt: new Date(Date.now() - 1000) }],
    ['password protected', { passwordProtected: true }],
  ])('returns gone for a %s database link', async (_label, overrides) => {
    const harness = createHarness();
    harness.cacheGet.mockResolvedValue(null);
    harness.findLink.mockResolvedValue(record(overrides));

    try {
      await harness.service.resolve('localhost:4000', 'unavailablelink');
      throw new Error('Expected resolution to fail');
    } catch (error) {
      expect(error).toBeInstanceOf(GoneException);
      expect(responseCode(error)).toBe('LINK_UNAVAILABLE');
    }

    expect(harness.cacheSet).not.toHaveBeenCalled();
  });
});
