import { describe, expect, it } from '@jest/globals';
import { createLinkSchema, linkListQuerySchema, updateLinkSchema } from '@linkforge/contracts';
import { isReservedShortCode } from '@linkforge/shared';

describe('link contracts', () => {
  it('accepts valid HTTP and HTTPS destinations', () => {
    expect(createLinkSchema.safeParse({ destinationUrl: 'https://example.com/a' }).success).toBe(
      true,
    );
    expect(createLinkSchema.safeParse({ destinationUrl: 'http://example.com' }).success).toBe(true);
  });

  it('rejects malformed, credentialed and non-HTTP destinations', () => {
    for (const destinationUrl of [
      'ftp://example.com/file',
      'javascript:alert(1)',
      'https://user:pass@example.com',
      'https://exa mple.com',
      'not-a-url',
    ]) {
      expect(createLinkSchema.safeParse({ destinationUrl }).success).toBe(false);
    }
  });

  it('accepts nullable optional fields', () => {
    const result = createLinkSchema.parse({
      destinationUrl: 'https://example.com',
      title: null,
      expiresAt: null,
      maxClicks: null,
    });

    expect(result.title).toBeNull();
    expect(result.expiresAt).toBeNull();
    expect(result.maxClicks).toBeNull();
  });

  it('validates aliases against the short-code pattern', () => {
    expect(
      createLinkSchema.safeParse({
        destinationUrl: 'https://example.com',
        shortCode: 'my-link_1',
      }).success,
    ).toBe(true);
    expect(
      createLinkSchema.safeParse({
        destinationUrl: 'https://example.com',
        shortCode: 'no spaces',
      }).success,
    ).toBe(false);
    expect(
      createLinkSchema.safeParse({
        destinationUrl: 'https://example.com',
        shortCode: 'ab',
      }).success,
    ).toBe(false);
  });

  it('reserves system aliases case-insensitively', () => {
    expect(isReservedShortCode('API')).toBe(true);
    expect(isReservedShortCode('my-link')).toBe(false);
  });

  it('requires at least one update field', () => {
    expect(updateLinkSchema.safeParse({}).success).toBe(false);
    expect(updateLinkSchema.safeParse({ status: 'disabled' }).success).toBe(true);
    expect(updateLinkSchema.safeParse({ title: null }).success).toBe(true);
  });

  it('parses list query defaults and coerces the page size', () => {
    const query = linkListQuerySchema.parse({ limit: '25' });

    expect(query.limit).toBe(25);
    expect(query.state).toBe('all');
  });

  it('rejects unsupported state filters', () => {
    expect(linkListQuerySchema.safeParse({ state: 'deleted' }).success).toBe(false);
  });
});
