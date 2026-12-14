import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  date,
  foreignKey,
  index,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { links } from './links';

export const clickEvents = pgTable(
  'click_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id').notNull(),
    linkId: uuid('link_id').notNull(),
    occurredAt: timestamp('occurred_at', { withTimezone: true }).defaultNow().notNull(),
    countryCode: text('country_code'),
    deviceType: text('device_type'),
    browser: text('browser'),
    os: text('os'),
    referrerHost: text('referrer_host'),
    visitorHash: text('visitor_hash'),
    isBot: boolean('is_bot').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    foreignKey({
      name: 'click_events_link_fk',
      columns: [table.linkId, table.workspaceId],
      foreignColumns: [links.id, links.workspaceId],
    }).onDelete('cascade'),
    index('click_events_link_time_idx').on(table.linkId, table.workspaceId, table.occurredAt),
    index('click_events_workspace_time_idx').on(table.workspaceId, table.occurredAt),
    check(
      'click_events_country_code_ck',
      sql`${table.countryCode} IS NULL OR ${table.countryCode} ~ '^[A-Z]{2}$'`,
    ),
  ],
);

export const linkDailyStats = pgTable(
  'link_daily_stats',
  {
    linkId: uuid('link_id').notNull(),
    workspaceId: uuid('workspace_id').notNull(),
    statDate: date('stat_date').notNull(),
    clicks: bigint('clicks', { mode: 'number' }).notNull().default(0),
    uniqueVisitors: bigint('unique_visitors', { mode: 'number' }).notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    primaryKey({
      name: 'link_daily_stats_pk',
      columns: [table.linkId, table.statDate],
    }),
    foreignKey({
      name: 'link_daily_stats_link_fk',
      columns: [table.linkId, table.workspaceId],
      foreignColumns: [links.id, links.workspaceId],
    }).onDelete('cascade'),
    index('link_daily_stats_workspace_date_idx').on(table.workspaceId, table.statDate),
    index('link_daily_stats_link_workspace_idx').on(table.linkId, table.workspaceId),
    check(
      'link_daily_stats_counts_ck',
      sql`${table.clicks} >= 0 AND ${table.uniqueVisitors} >= 0 AND ${table.uniqueVisitors} <= ${table.clicks}`,
    ),
  ],
);
