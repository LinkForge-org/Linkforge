import { sql } from 'drizzle-orm';
import { check, index, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { user } from './auth';
import { workspaceRoleEnum } from './enums';
import { workspaces } from './workspaces';

export const workspaceInvitations = pgTable(
  'workspace_invitations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    email: text('email').notNull(),
    role: workspaceRoleEnum('role').notNull(),
    invitedByUserId: text('invited_by_user_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    tokenHash: text('token_hash').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    acceptedAt: timestamp('accepted_at', { withTimezone: true }),
    acceptedByUserId: text('accepted_by_user_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex('workspace_invitations_token_hash_uq').on(table.tokenHash),
    uniqueIndex('workspace_invitations_pending_email_uq')
      .on(table.workspaceId, sql`lower(${table.email})`)
      .where(sql`${table.acceptedAt} IS NULL AND ${table.revokedAt} IS NULL`),
    index('workspace_invitations_workspace_created_idx').on(table.workspaceId, table.createdAt),
    index('workspace_invitations_email_idx').on(sql`lower(${table.email})`),
    check(
      'workspace_invitations_email_ck',
      sql`char_length(btrim(${table.email})) BETWEEN 3 AND 320 AND position('@' in ${table.email}) > 1`,
    ),
    check('workspace_invitations_role_ck', sql`${table.role} <> 'owner'`),
    check('workspace_invitations_expiry_ck', sql`${table.expiresAt} > ${table.createdAt}`),
    check(
      'workspace_invitations_terminal_ck',
      sql`NOT (${table.acceptedAt} IS NOT NULL AND ${table.revokedAt} IS NOT NULL)`,
    ),
  ],
);
