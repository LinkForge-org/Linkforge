import {
  LINK_LIST_STATES,
  LINK_STATUSES,
  SHORT_CODE_PATTERN,
  isHttpUrl,
} from '@linkforge/shared';
import { z } from 'zod';
import { cursorPaginationQuerySchema } from './common';

export const destinationUrlSchema = z
  .string()
  .trim()
  .min(1, 'Enter a destination URL')
  .max(2048, 'Destination URL must be 2048 characters or fewer')
  .refine(isHttpUrl, 'Enter a valid HTTP or HTTPS URL');

const titleSchema = z.union([z.string().trim().min(1).max(200), z.null()]);

const shortCodeSchema = z
  .string()
  .trim()
  .regex(SHORT_CODE_PATTERN, 'Use 3-64 letters, numbers, underscores or hyphens');

const expiresAtSchema = z.union([z.iso.datetime({ offset: true }), z.null()]);

const maxClicksSchema = z.union([
  z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  z.null(),
]);

export const linkStatusSchema = z.enum(LINK_STATUSES);
export const linkListStateSchema = z.enum(LINK_LIST_STATES);

export const createLinkSchema = z.object({
  destinationUrl: destinationUrlSchema,
  title: titleSchema.optional(),
  shortCode: shortCodeSchema.optional(),
  expiresAt: expiresAtSchema.optional(),
  maxClicks: maxClicksSchema.optional(),
});

export const updateLinkSchema = z
  .object({
    destinationUrl: destinationUrlSchema.optional(),
    title: titleSchema.optional(),
    status: linkStatusSchema.optional(),
    expiresAt: expiresAtSchema.optional(),
    maxClicks: maxClicksSchema.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Provide at least one field to update',
  });

export const linkListQuerySchema = cursorPaginationQuerySchema.extend({
  search: z.string().trim().max(200).optional(),
  state: linkListStateSchema.default('all'),
});

export const linkSummarySchema = z.object({
  id: z.uuid(),
  workspaceId: z.uuid(),
  shortCode: z.string().min(1),
  shortUrl: z.url(),
  destinationUrl: z.url(),
  title: z.string().nullable(),
  status: linkStatusSchema,
  isExpired: z.boolean(),
  expiresAt: z.string().nullable(),
  maxClicks: z.number().int().positive().nullable(),
  clickCount: z.number().int().nonnegative(),
  domain: z.object({
    id: z.uuid(),
    hostname: z.string().min(1),
    isPlatform: z.boolean(),
  }),
  createdByUserId: z.string().nullable(),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

export const linkListMetaSchema = z.object({
  nextCursor: z.string().nullable(),
  total: z.number().int().nonnegative(),
});

export const linkListPageSchema = z.object({
  data: z.array(linkSummarySchema),
  meta: linkListMetaSchema,
});

export const deleteLinkResultSchema = z.object({
  id: z.uuid(),
});

export type CreateLinkInput = z.infer<typeof createLinkSchema>;
export type UpdateLinkInput = z.infer<typeof updateLinkSchema>;
export type LinkListQuery = z.infer<typeof linkListQuerySchema>;
export type LinkListStateContract = z.infer<typeof linkListStateSchema>;
export type LinkStatusContract = z.infer<typeof linkStatusSchema>;
export type LinkSummary = z.infer<typeof linkSummarySchema>;
export type LinkListMeta = z.infer<typeof linkListMetaSchema>;
export type LinkListPage = z.infer<typeof linkListPageSchema>;
export type DeleteLinkResult = z.infer<typeof deleteLinkResultSchema>;
