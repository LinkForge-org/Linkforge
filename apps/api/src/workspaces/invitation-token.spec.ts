import { describe, expect, it } from '@jest/globals';
import {
  generateInvitationToken,
  hashInvitationToken,
  INVITATION_TTL_MS,
} from './invitation-token';

describe('invitation tokens', () => {
  it('generates distinct URL-safe tokens with at least 256 bits of entropy', () => {
    const first = generateInvitationToken();
    const second = generateInvitationToken();

    expect(first).not.toBe(second);
    expect(first).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(second).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it('stores deterministic SHA-256 hashes rather than raw tokens', () => {
    const token = generateInvitationToken();
    const hash = hashInvitationToken(token);

    expect(hash).toMatch(/^[a-f0-9]{64}$/);
    expect(hash).toBe(hashInvitationToken(token));
    expect(hash).not.toContain(token);
  });

  it('uses a seven-day invitation lifetime', () => {
    expect(INVITATION_TTL_MS).toBe(7 * 24 * 60 * 60 * 1000);
  });
});
