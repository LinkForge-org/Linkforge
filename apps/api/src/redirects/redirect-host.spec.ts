import { describe, expect, it } from '@jest/globals';
import { isRedirectableShortCode, normalizeRedirectHost } from './redirect-host';

describe('normalizeRedirectHost', () => {
  it('normalizes host casing, ports and a trailing dot', () => {
    expect(normalizeRedirectHost('LOCALHOST:4000')).toBe('localhost');
    expect(normalizeRedirectHost('Example.COM.:443')).toBe('example.com');
  });

  it('rejects missing and malformed hosts', () => {
    expect(normalizeRedirectHost(undefined)).toBeNull();
    expect(normalizeRedirectHost('')).toBeNull();
    expect(normalizeRedirectHost('https://example.com/path')).toBeNull();
    expect(normalizeRedirectHost('example.com/path')).toBeNull();
  });
});

describe('isRedirectableShortCode', () => {
  it('accepts valid non-reserved codes', () => {
    expect(isRedirectableShortCode('my-link_1')).toBe(true);
    expect(isRedirectableShortCode('AbC123x')).toBe(true);
  });

  it('rejects malformed and reserved codes', () => {
    expect(isRedirectableShortCode('ab')).toBe(false);
    expect(isRedirectableShortCode('with space')).toBe(false);
    expect(isRedirectableShortCode('API')).toBe(false);
    expect(isRedirectableShortCode('docs')).toBe(false);
  });
});
