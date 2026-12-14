import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  index,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { user } from './auth';
import { domains } from './domains';
import { linkStatusEnum } from './enums';
import { workspaces } from './workspaces';

export const links = pgTable(
  'links',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    domainId: uuid('domain_id')
      .notNull()
      .references(() => domains.id, { onDelete: 'cascade' }),
    shortCode: text('short_code').notNull(),
    destinationUrl: text('destination_url').notNull(),
    title: text('title'),
    status: linkStatusEnum('status').notNull().default('active'),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    maxClicks: bigint('max_clicks', { mode: 'number' }),
    clickCount: bigint('click_count', { mode: 'number' }).notNull().default(0),
    passwordHash: text('password_hash'),
    trackAnalytics: boolean('track_analytics').notNull().default(true),
    createdByUserId: text('created_by_user_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    unique('links_id_workspace_uq').on(table.id, table.workspaceId),
    uniqueIndex('links_domain_short_code_uq')
      .on(table.domainId, table.shortCode)
      .where(sql`${table.deletedAt} IS NULL`),
    index('links_workspace_created_idx').on(table.workspaceId, table.createdAt),
    index('links_workspace_status_idx').on(table.workspaceId, table.status),
    index('links_domain_idx').on(table.domainId),
    index('links_created_by_idx').on(table.createdByUserId),
    index('links_expires_at_idx')
      .on(table.expiresAt)
      .where(sql`${table.expiresAt} IS NOT NULL`),
    check('links_short_code_ck', sql`${table.shortCode} ~ '^[A-Za-z0-9_-]{3,64}$'`),
    check('links_destination_url_ck', sql`${table.destinationUrl} ~* '^https?://[^[:space:]]+$'`),
    check(
      'links_title_ck',
      sql`${table.title} IS NULL OR char_length(btrim(${table.title})) BETWEEN 1 AND 200`,
    ),
    check('links_max_clicks_ck', sql`${table.maxClicks} IS NULL OR ${table.maxClicks} > 0`),
    check('links_click_count_ck', sql`${table.clickCount} >= 0`),
    check(
      'links_click_limit_ck',
      sql`${table.maxClicks} IS NULL OR ${table.clickCount} <= ${table.maxClicks}`,
    ),
  ],
);
