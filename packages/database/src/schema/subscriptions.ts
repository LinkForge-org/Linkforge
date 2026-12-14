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
import { subscriptionStatusEnum } from './enums';
import { workspaces } from './workspaces';

export const subscriptions = pgTable(
  'subscriptions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    plan: text('plan').notNull().default('free'),
    status: subscriptionStatusEnum('status').notNull().default('active'),
    provider: text('provider'),
    providerCustomerId: text('provider_customer_id'),
    providerSubscriptionId: text('provider_subscription_id'),
    currentPeriodStart: timestamp('current_period_start', { withTimezone: true }),
    currentPeriodEnd: timestamp('current_period_end', { withTimezone: true }),
    cancelAtPeriodEnd: boolean('cancel_at_period_end').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex('subscriptions_workspace_uq').on(table.workspaceId),
    uniqueIndex('subscriptions_provider_subscription_uq')
      .on(table.providerSubscriptionId)
      .where(sql`${table.providerSubscriptionId} IS NOT NULL`),
    index('subscriptions_provider_customer_idx').on(table.provider, table.providerCustomerId),
    check('subscriptions_plan_ck', sql`char_length(btrim(${table.plan})) BETWEEN 1 AND 50`),
    check(
      'subscriptions_period_ck',
      sql`${table.currentPeriodStart} IS NULL OR ${table.currentPeriodEnd} IS NULL OR ${table.currentPeriodEnd} > ${table.currentPeriodStart}`,
    ),
  ],
);
