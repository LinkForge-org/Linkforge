import { sql } from 'drizzle-orm';
import { foreignKey, index, jsonb, pgTable, timestamp, uuid } from 'drizzle-orm/pg-core';
import { qrCodeFormatEnum } from './enums';
import { links } from './links';

export const qrCodes = pgTable(
  'qr_codes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id').notNull(),
    linkId: uuid('link_id').notNull(),
    format: qrCodeFormatEnum('format').notNull().default('png'),
    settings: jsonb('settings')
      .$type<Record<string, unknown>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    foreignKey({
      name: 'qr_codes_link_fk',
      columns: [table.linkId, table.workspaceId],
      foreignColumns: [links.id, links.workspaceId],
    }).onDelete('cascade'),
    index('qr_codes_link_workspace_idx').on(table.linkId, table.workspaceId),
    index('qr_codes_workspace_idx').on(table.workspaceId),
  ],
);
