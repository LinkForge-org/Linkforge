import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { user } from './auth';

export const workspaces = pgTable(
  'workspaces',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: text('name').notNull(),
    slug: text('slug').notNull(),
    isPersonal: boolean('is_personal').notNull().default(false),
    timezone: text('timezone').notNull().default('UTC'),
    createdByUserId: text('created_by_user_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex('workspaces_slug_uq').on(sql`lower(${table.slug})`),
    uniqueIndex('workspaces_one_personal_uq')
      .on(table.createdByUserId)
      .where(sql`${table.isPersonal} = true AND ${table.createdByUserId} IS NOT NULL`),
    index('workspaces_created_by_idx').on(table.createdByUserId),
    check('workspaces_slug_ck', sql`${table.slug} ~ '^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$'`),
    check('workspaces_name_ck', sql`char_length(btrim(${table.name})) BETWEEN 1 AND 120`),
    check(
      'workspaces_personal_ck',
      sql`${table.isPersonal} = false OR ${table.createdByUserId} IS NOT NULL`,
    ),
  ],
);
