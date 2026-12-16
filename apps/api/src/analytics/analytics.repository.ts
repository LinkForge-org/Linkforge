import { Injectable } from '@nestjs/common';
import { and, desc, eq, gte, isNull, lte, sql } from 'drizzle-orm';
import { linkDailyStats, links } from '@linkforge/database';
import type { WorkspaceAnalyticsTopLink } from '@linkforge/contracts';
import { DatabaseService } from '../database/database.service';
import type { AnalyticsDailyRow } from './analytics-range';

@Injectable()
export class AnalyticsRepository {
  constructor(private readonly database: DatabaseService) {}

  async workspaceDailyClicks(
    workspaceId: string,
    from: string,
    to: string,
  ): Promise<AnalyticsDailyRow[]> {
    return this.database.db
      .select({
        date: linkDailyStats.statDate,
        clicks: sql<number>`sum(${linkDailyStats.clicks})::int`,
      })
      .from(linkDailyStats)
      .where(
        and(
          eq(linkDailyStats.workspaceId, workspaceId),
          gte(linkDailyStats.statDate, from),
          lte(linkDailyStats.statDate, to),
        ),
      )
      .groupBy(linkDailyStats.statDate);
  }

  async linkDailyClicks(
    workspaceId: string,
    linkId: string,
    from: string,
    to: string,
  ): Promise<AnalyticsDailyRow[]> {
    return this.database.db
      .select({
        date: linkDailyStats.statDate,
        clicks: linkDailyStats.clicks,
      })
      .from(linkDailyStats)
      .where(
        and(
          eq(linkDailyStats.workspaceId, workspaceId),
          eq(linkDailyStats.linkId, linkId),
          gte(linkDailyStats.statDate, from),
          lte(linkDailyStats.statDate, to),
        ),
      );
  }

  async topLinks(
    workspaceId: string,
    from: string,
    to: string,
    limit = 5,
  ): Promise<WorkspaceAnalyticsTopLink[]> {
    return this.database.db
      .select({
        linkId: linkDailyStats.linkId,
        title: links.title,
        shortCode: links.shortCode,
        clicks: sql<number>`sum(${linkDailyStats.clicks})::int`,
      })
      .from(linkDailyStats)
      .innerJoin(links, eq(links.id, linkDailyStats.linkId))
      .where(
        and(
          eq(linkDailyStats.workspaceId, workspaceId),
          eq(links.workspaceId, workspaceId),
          isNull(links.deletedAt),
          gte(linkDailyStats.statDate, from),
          lte(linkDailyStats.statDate, to),
        ),
      )
      .groupBy(linkDailyStats.linkId, links.title, links.shortCode)
      .orderBy(desc(sql`sum(${linkDailyStats.clicks})`))
      .limit(limit);
  }

  async linkExists(workspaceId: string, linkId: string): Promise<boolean> {
    const rows = await this.database.db
      .select({ id: links.id })
      .from(links)
      .where(and(eq(links.workspaceId, workspaceId), eq(links.id, linkId), isNull(links.deletedAt)))
      .limit(1);

    return rows.length > 0;
  }
}
