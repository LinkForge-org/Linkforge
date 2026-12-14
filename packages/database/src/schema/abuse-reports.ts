import { sql } from 'drizzle-orm';
import { check, index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { user } from './auth';
import { abuseReportStatusEnum } from './enums';
import { links } from './links';
import { workspaces } from './workspaces';

export const abuseReports = pgTable(
  'abuse_reports',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id').references(() => workspaces.id, {
      onDelete: 'set null',
    }),
    linkId: uuid('link_id').references(() => links.id, { onDelete: 'set null' }),
    reportedUrl: text('reported_url').notNull(),
    reporterEmail: text('reporter_email'),
    reason: text('reason').notNull(),
    details: text('details'),
    status: abuseReportStatusEnum('status').notNull().default('open'),
    resolutionNotes: text('resolution_notes'),
    reviewedByUserId: text('reviewed_by_user_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index('abuse_reports_status_created_idx').on(table.status, table.createdAt),
    index('abuse_reports_workspace_idx').on(table.workspaceId),
    index('abuse_reports_link_idx').on(table.linkId),
    index('abuse_reports_reviewed_by_idx').on(table.reviewedByUserId),
    check('abuse_reports_reported_url_ck', sql`${table.reportedUrl} ~* '^https?://[^[:space:]]+$'`),
    check('abuse_reports_reason_ck', sql`char_length(btrim(${table.reason})) BETWEEN 1 AND 100`),
    check(
      'abuse_reports_reporter_email_ck',
      sql`${table.reporterEmail} IS NULL OR (position('@' in ${table.reporterEmail}) > 1 AND char_length(${table.reporterEmail}) <= 254)`,
    ),
  ],
);
