import { Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { eq } from 'drizzle-orm';
import { domains } from '@linkforge/database';
import { DatabaseService } from '../database/database.service';

@Injectable()
export class PlatformDomainService implements OnApplicationBootstrap {
  private readonly logger = new Logger(PlatformDomainService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly config: ConfigService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    const hostname = this.config.getOrThrow<string>('PLATFORM_DOMAIN');
    const existing = await this.database.db
      .select()
      .from(domains)
      .where(eq(domains.isPlatform, true))
      .limit(1);

    const platformDomain = existing[0];

    if (platformDomain) {
      if (platformDomain.hostname !== hostname) {
        throw new Error(
          `Platform domain is already configured as ${platformDomain.hostname}; expected ${hostname}`,
        );
      }

      if (!platformDomain.isDefault || !platformDomain.isActive) {
        await this.database.db
          .update(domains)
          .set({
            isDefault: true,
            isActive: true,
            verificationStatus: 'verified',
            verifiedAt: platformDomain.verifiedAt ?? new Date(),
          })
          .where(eq(domains.id, platformDomain.id));
      }

      this.logger.log(JSON.stringify({ event: 'platform_domain.ready', hostname }));
      return;
    }

    await this.database.db
      .insert(domains)
      .values({
        hostname,
        isPlatform: true,
        isDefault: true,
        isActive: true,
        verificationStatus: 'verified',
        verifiedAt: new Date(),
      })
      .onConflictDoNothing();

    const created = await this.database.db
      .select()
      .from(domains)
      .where(eq(domains.isPlatform, true))
      .limit(1);

    if (!created[0] || created[0].hostname !== hostname) {
      throw new Error(`Unable to configure platform domain ${hostname}`);
    }

    this.logger.log(JSON.stringify({ event: 'platform_domain.created', hostname }));
  }
}
