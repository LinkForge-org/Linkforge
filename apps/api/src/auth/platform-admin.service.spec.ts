import { ConfigService } from '@nestjs/config';
import { describe, expect, it } from '@jest/globals';
import { PlatformAdminService } from './platform-admin.service';

describe('PlatformAdminService', () => {
  it('matches allowlisted emails case-insensitively after trimming', () => {
    const service = new PlatformAdminService(
      new ConfigService({ PLATFORM_ADMIN_EMAILS: ' Admin@Example.com, ops@example.com ' }),
    );

    expect(service.isPlatformAdmin('admin@example.com')).toBe(true);
    expect(service.isPlatformAdmin('OPS@EXAMPLE.COM')).toBe(true);
    expect(service.isPlatformAdmin('user@example.com')).toBe(false);
  });

  it('denies everyone when the allowlist is empty', () => {
    const service = new PlatformAdminService(new ConfigService({ PLATFORM_ADMIN_EMAILS: '' }));

    expect(service.isPlatformAdmin('admin@example.com')).toBe(false);
  });
});
