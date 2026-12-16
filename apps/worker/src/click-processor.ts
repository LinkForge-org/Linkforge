import { and, eq, isNull, sql } from 'drizzle-orm';
import type { ClickEventJob } from '@linkforge/contracts';
import { clickEvents, linkDailyStats, links, type Database } from '@linkforge/database';

export async function processClickEvent(database: Database, job: ClickEventJob): Promise<void> {
  const occurredAt = new Date(job.occurredAt);
  const statDate = occurredAt.toISOString().slice(0, 10);

  await database.transaction(async (tx) => {
    const inserted = await tx
      .insert(clickEvents)
      .values({
        id: job.eventId,
        workspaceId: job.workspaceId,
        linkId: job.linkId,
        occurredAt,
        referrerHost: job.referrerHost,
        isBot: job.isBot,
      })
      .onConflictDoNothing({ target: clickEvents.id })
      .returning({ id: clickEvents.id });

    if (!inserted[0]) {
      return;
    }

    await tx
      .insert(linkDailyStats)
      .values({
        linkId: job.linkId,
        workspaceId: job.workspaceId,
        statDate,
        clicks: 1,
      })
      .onConflictDoUpdate({
        target: [linkDailyStats.linkId, linkDailyStats.statDate],
        set: {
          clicks: sql`${linkDailyStats.clicks} + 1`,
          updatedAt: new Date(),
        },
      });

    if (job.incrementLinkCount) {
      await tx
        .update(links)
        .set({
          clickCount: sql`${links.clickCount} + 1`,
          updatedAt: sql`${links.updatedAt}`,
        })
        .where(
          and(
            eq(links.id, job.linkId),
            eq(links.workspaceId, job.workspaceId),
            isNull(links.deletedAt),
            isNull(links.maxClicks),
          ),
        );
    }
  });
}
