import { ConfigService } from '@nestjs/config';
import { describe, expect, it } from '@jest/globals';
import { AuditService } from './audit.service';
import type { DatabaseService } from '../database/database.service';

describe('AuditService.hashIp', () => {
  it('produces stable, non-reversible hashes and handles missing addresses', () => {
    const service = new AuditService(
      {} as DatabaseService,
      new ConfigService({
        AUDIT_IP_HASH_SECRET: 'a'.repeat(32),
        BETTER_AUTH_SECRET: 'b'.repeat(32),
      }),
    );

    const first = service.hashIp('203.0.113.10');

    expect(first).toMatch(/^[a-f0-9]{64}$/);
    expect(first).not.toContain('203.0.113.10');
    expect(service.hashIp('203.0.113.10')).toBe(first);
    expect(service.hashIp('203.0.113.11')).not.toBe(first);
    expect(service.hashIp(null)).toBeNull();
    expect(service.hashIp('')).toBeNull();
  });

  it('falls back to BETTER_AUTH_SECRET when no dedicated secret is configured', () => {
    const service = new AuditService(
      {} as DatabaseService,
      new ConfigService({
        AUDIT_IP_HASH_SECRET: undefined,
        BETTER_AUTH_SECRET: 'c'.repeat(32),
      }),
    );

    expect(service.hashIp('203.0.113.10')).toMatch(/^[a-f0-9]{64}$/);
  });
});
