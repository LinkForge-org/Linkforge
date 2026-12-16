import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

function parseAdminEmails(raw: string | undefined): ReadonlySet<string> {
  return new Set(
    (raw ?? '')
      .split(',')
      .map((email) => email.trim().toLowerCase())
      .filter((email) => email.length > 0),
  );
}

@Injectable()
export class PlatformAdminService {
  private readonly adminEmails: ReadonlySet<string>;

  constructor(config: ConfigService) {
    this.adminEmails = parseAdminEmails(config.get<string>('PLATFORM_ADMIN_EMAILS'));
  }

  isPlatformAdmin(email: string): boolean {
    return this.adminEmails.has(email.trim().toLowerCase());
  }
}
