import { z } from 'zod';

export const CLICK_EVENTS_QUEUE_NAME = 'linkforge-click-events';
export const CLICK_EVENT_JOB_NAME = 'click';

export const ANALYTICS_RANGE_DAYS = [7, 30, 90] as const;

const analyticsDaysSchema = z.coerce
  .number()
  .int()
  .refine(
    (value) => (ANALYTICS_RANGE_DAYS as readonly number[]).includes(value),
    'Choose a supported analytics range',
  )
  .default(30);

export const analyticsQuerySchema = z.object({
  days: analyticsDaysSchema,
});

export const clickEventJobSchema = z.object({
  eventId: z.uuid(),
  linkId: z.uuid(),
  workspaceId: z.uuid(),
  occurredAt: z.iso.datetime({ offset: true }),
  referrerHost: z.string().trim().min(1).max(253).nullable(),
  isBot: z.boolean(),
  incrementLinkCount: z.boolean(),
});

export const analyticsPointSchema = z.object({
  date: z.iso.date(),
  clicks: z.number().int().nonnegative(),
});

export const analyticsRangeSchema = z.object({
  days: z.number().int().positive(),
  from: z.iso.date(),
  to: z.iso.date(),
  timezone: z.literal('UTC'),
});

export const linkAnalyticsSchema = z.object({
  linkId: z.uuid(),
  totalClicks: z.number().int().nonnegative(),
  series: z.array(analyticsPointSchema),
  range: analyticsRangeSchema,
});

export const workspaceAnalyticsTopLinkSchema = z.object({
  linkId: z.uuid(),
  title: z.string().nullable(),
  shortCode: z.string().min(1),
  clicks: z.number().int().nonnegative(),
});

export const workspaceAnalyticsSchema = z.object({
  totalClicks: z.number().int().nonnegative(),
  series: z.array(analyticsPointSchema),
  topLinks: z.array(workspaceAnalyticsTopLinkSchema),
  range: analyticsRangeSchema,
});

export type AnalyticsQuery = z.infer<typeof analyticsQuerySchema>;
export type AnalyticsRangeDays = (typeof ANALYTICS_RANGE_DAYS)[number];
export type ClickEventJob = z.infer<typeof clickEventJobSchema>;
export type AnalyticsPoint = z.infer<typeof analyticsPointSchema>;
export type AnalyticsRange = z.infer<typeof analyticsRangeSchema>;
export type LinkAnalytics = z.infer<typeof linkAnalyticsSchema>;
export type WorkspaceAnalyticsTopLink = z.infer<typeof workspaceAnalyticsTopLinkSchema>;
export type WorkspaceAnalytics = z.infer<typeof workspaceAnalyticsSchema>;
