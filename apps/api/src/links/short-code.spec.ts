import { describe, expect, it } from '@jest/globals';
import { SHORT_CODE_PATTERN } from '@linkforge/shared';
import { generateShortCode } from './short-code';

describe('generateShortCode', () => {
  it('generates a seven-character Base62 code by default', () => {
    const code = generateShortCode();

    expect(code).toHaveLength(7);
    expect(code).toMatch(SHORT_CODE_PATTERN);
  });

  it('supports explicit lengths within the database bounds', () => {
    expect(generateShortCode(3)).toHaveLength(3);
    expect(generateShortCode(64)).toHaveLength(64);
  });

  it('rejects lengths outside the database bounds', () => {
    expect(() => generateShortCode(2)).toThrow(RangeError);
    expect(() => generateShortCode(65)).toThrow(RangeError);
    expect(() => generateShortCode(7.5)).toThrow(RangeError);
  });

  it('produces varied codes', () => {
    const codes = new Set(Array.from({ length: 100 }, () => generateShortCode()));

    expect(codes.size).toBeGreaterThan(95);
  });
});
