import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from '@jest/globals';
import { decodeLinkCursor, encodeLinkCursor } from './link-cursor';

describe('link cursor', () => {
  it('round-trips a cursor', () => {
    const id = '11111111-1111-4111-8111-111111111111';
    const createdAt = new Date('2026-12-14T20:00:00.000Z');
    const decoded = decodeLinkCursor(encodeLinkCursor({ id, createdAt }));

    expect(decoded.id).toBe(id);
    expect(decoded.createdAt.toISOString()).toBe(createdAt.toISOString());
  });

  it('rejects malformed cursors', () => {
    expect(() => decodeLinkCursor('not-a-cursor')).toThrow(BadRequestException);
  });

  it('rejects structurally invalid cursors', () => {
    const invalid = Buffer.from(JSON.stringify({ id: 'nope' })).toString('base64url');

    expect(() => decodeLinkCursor(invalid)).toThrow(BadRequestException);
  });
});
