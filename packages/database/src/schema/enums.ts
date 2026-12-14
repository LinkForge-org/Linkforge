import { pgEnum } from 'drizzle-orm/pg-core';

export const workspaceRoleEnum = pgEnum('workspace_role', ['owner', 'admin', 'editor', 'viewer']);

export const domainVerificationStatusEnum = pgEnum('domain_verification_status', [
  'pending',
  'verified',
  'failed',
]);

export const linkStatusEnum = pgEnum('link_status', ['active', 'paused', 'disabled']);

export const subscriptionStatusEnum = pgEnum('subscription_status', [
  'trialing',
  'active',
  'past_due',
  'canceled',
  'incomplete',
  'unpaid',
]);

export const qrCodeFormatEnum = pgEnum('qr_code_format', ['png', 'svg']);

export const abuseReportStatusEnum = pgEnum('abuse_report_status', [
  'open',
  'reviewing',
  'resolved',
  'dismissed',
]);
