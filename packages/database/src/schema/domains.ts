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
import { domainVerificationStatusEnum } from './enums';
import { workspaces } from './workspaces';

export const domains = pgTable(
  'domains',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id').references(() => workspaces.id, {
      onDelete: 'cascade',
    }),
    hostname: text('hostname').notNull(),
    isPlatform: boolean('is_platform').notNull().default(false),
    isDefault: boolean('is_default').notNull().default(false),
    isActive: boolean('is_active').notNull().default(false),
    verificationStatus: domainVerificationStatusEnum('verification_status')
      .notNull()
      .default('pending'),
    verificationTokenHash: text('verification_token_hash'),
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
    lastCheckedAt: timestamp('last_checked_at', { withTimezone: true }),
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
    uniqueIndex('domains_hostname_uq').on(sql`lower(${table.hostname})`),
    uniqueIndex('domains_one_platform_uq')
      .on(table.isPlatform)
      .where(sql`${table.isPlatform} = true`),
    uniqueIndex('domains_one_default_uq')
      .on(table.isDefault)
      .where(sql`${table.isDefault} = true`),
    index('domains_workspace_idx').on(table.workspaceId),
    index('domains_created_by_idx').on(table.createdByUserId),
    check(
      'domains_scope_ck',
      sql`((${table.isPlatform} = true AND ${table.workspaceId} IS NULL) OR (${table.isPlatform} = false AND ${table.workspaceId} IS NOT NULL))`,
    ),
    check(
      'domains_default_ck',
      sql`(${table.isDefault} = false OR (${table.isPlatform} = true AND ${table.isActive} = true))`,
    ),
    check(
      'domains_hostname_ck',
      sql`${table.hostname} = lower(${table.hostname}) AND ${table.hostname} ~ '^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$' AND char_length(${table.hostname}) BETWEEN 1 AND 253`,
    ),
    check(
      'domains_active_ck',
      sql`${table.isActive} = false OR ${table.verificationStatus} = 'verified'`,
    ),
    check(
      'domains_verified_at_ck',
      sql`(${table.verificationStatus} = 'verified' AND ${table.verifiedAt} IS NOT NULL) OR (${table.verificationStatus} <> 'verified' AND ${table.verifiedAt} IS NULL)`,
    ),
  ],
);
