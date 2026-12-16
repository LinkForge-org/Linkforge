import { describe, expect, it } from '@jest/globals';
import { extractReferrerHost, isLikelyBot } from './click-context';

describe('extractReferrerHost', () => {
  it('returns the lowercase hostname for http referrers', () => {
    expect(extractReferrerHost('https://News.Example.com/article?utm=1')).toBe('news.example.com');
  });

  it('rejects missing, malformed, and non-http referrers', () => {
    expect(extractReferrerHost(null)).toBeNull();
    expect(extractReferrerHost('not a url')).toBeNull();
    expect(extractReferrerHost('mailto:hello@example.com')).toBeNull();
  });
});

describe('isLikelyBot', () => {
  it('detects common crawler and automation user agents', () => {
    expect(isLikelyBot('Mozilla/5.0 (compatible; Googlebot/2.1)')).toBe(true);
    expect(isLikelyBot('curl/8.5.0')).toBe(true);
    expect(isLikelyBot('Mozilla/5.0 HeadlessChrome/120')).toBe(true);
  });

  it('does not flag normal browser user agents', () => {
    expect(
      isLikelyBot(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36',
      ),
    ).toBe(false);
    expect(isLikelyBot(undefined)).toBe(false);
  });
});
