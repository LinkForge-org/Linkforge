import { Injectable } from '@nestjs/common';
import { and, eq, gt, isNotNull, isNull, or, sql } from 'drizzle-orm';
import { domains, links } from '@linkforge/database';
import { DatabaseService } from '../database/database.service';
import type { RedirectRecord } from './redirect.types';

@Injectable()
export class RedirectsRepository {
  constructor(private readonly database: DatabaseService) {}

  async findLink(hostname: string, shortCode: string): Promise<RedirectRecord | null> {
    const rows = await this.database.db
      .select({
        id: links.id,
        workspaceId: links.workspaceId,
        destinationUrl: links.destinationUrl,
        status: links.status,
        expiresAt: links.expiresAt,
        maxClicks: links.maxClicks,
        passwordHash: links.passwordHash,
        trackAnalytics: links.trackAnalytics,
      })
      .from(links)
      .innerJoin(domains, eq(domains.id, links.domainId))
      .where(
        and(
          eq(domains.hostname, hostname),
          eq(domains.isActive, true),
          eq(domains.verificationStatus, 'verified'),
          eq(links.shortCode, shortCode),
          isNull(links.deletedAt),
        ),
      )
      .limit(1);

    const row = rows[0];

    if (!row) {
      return null;
    }

    return {
      id: row.id,
      workspaceId: row.workspaceId,
      destinationUrl: row.destinationUrl,
      status: row.status,
      expiresAt: row.expiresAt,
      maxClicks: row.maxClicks,
      passwordProtected: row.passwordHash !== null,
      trackAnalytics: row.trackAnalytics,
    };
  }

  async claimLimitedClick(linkId: string, now: Date): Promise<string | null> {
    const rows = await this.database.db
      .update(links)
      .set({
        clickCount: sql`${links.clickCount} + 1`,
        updatedAt: sql`${links.updatedAt}`,
      })
      .where(
        and(
          eq(links.id, linkId),
          isNull(links.deletedAt),
          eq(links.status, 'active'),
          or(isNull(links.expiresAt), gt(links.expiresAt, now)),
          isNull(links.passwordHash),
          isNotNull(links.maxClicks),
          sql`${links.clickCount} < ${links.maxClicks}`,
        ),
      )
      .returning({ destinationUrl: links.destinationUrl });

    return rows[0]?.destinationUrl ?? null;
  }
}
