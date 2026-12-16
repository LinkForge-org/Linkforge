import { z } from 'zod';

export const ABUSE_REPORT_REASONS = [
  'phishing',
  'malware',
  'spam',
  'harassment',
  'copyright',
  'other',
] as const;

export const ABUSE_REPORT_STATUSES = ['open', 'reviewing', 'resolved', 'dismissed'] as const;

export const abuseReportReasonSchema = z.enum(ABUSE_REPORT_REASONS);
export const abuseReportStatusSchema = z.enum(ABUSE_REPORT_STATUSES);

function isSafeHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);

    return (
      (url.protocol === 'http:' || url.protocol === 'https:') &&
      url.username.length === 0 &&
      url.password.length === 0
    );
  } catch {
    return false;
  }
}

const reportedUrlSchema = z
  .string()
  .trim()
  .min(1)
  .max(2048)
  .refine(isSafeHttpUrl, 'Enter a valid http or https URL');

const optionalDetailsSchema = z
  .string()
  .trim()
  .max(4000)
  .optional()
  .transform((value) => (value ? value : undefined));

export const createAbuseReportSchema = z.object({
  reportedUrl: reportedUrlSchema,
  reason: abuseReportReasonSchema,
  reporterEmail: z
    .email()
    .max(254)
    .optional()
    .transform((value) => value?.toLowerCase()),
  details: optionalDetailsSchema,
});

export const abuseReportReceiptSchema = z.object({
  id: z.uuid(),
  status: abuseReportStatusSchema,
  createdAt: z.string().min(1),
});

export const abuseReportLinkSchema = z.object({
  id: z.uuid(),
  shortCode: z.string().min(1),
  destinationUrl: z.string().min(1),
  status: z.string().min(1),
});

export const abuseReportWorkspaceSchema = z.object({
  id: z.uuid(),
  name: z.string().min(1),
  slug: z.string().min(1),
});

export const abuseReportSchema = z.object({
  id: z.uuid(),
  workspaceId: z.uuid().nullable(),
  linkId: z.uuid().nullable(),
  reportedUrl: z.string().min(1),
  reporterEmail: z.string().nullable(),
  reason: abuseReportReasonSchema,
  details: z.string().nullable(),
  status: abuseReportStatusSchema,
  resolutionNotes: z.string().nullable(),
  reviewedByUserId: z.string().nullable(),
  reviewedAt: z.string().nullable(),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
  link: abuseReportLinkSchema.nullable(),
  workspace: abuseReportWorkspaceSchema.nullable(),
});

export const abuseReportListQuerySchema = z.object({
  status: abuseReportStatusSchema.optional(),
  cursor: z.string().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

export const abuseReportListPageSchema = z.object({
  data: z.array(abuseReportSchema),
  meta: z.object({
    nextCursor: z.string().nullable(),
    total: z.number().int().nonnegative(),
  }),
});

export const updateAbuseReportSchema = z
  .object({
    status: abuseReportStatusSchema,
    resolutionNotes: z
      .string()
      .trim()
      .max(4000)
      .nullable()
      .optional()
      .transform((value) => (value ? value : null)),
  })
  .superRefine((value, context) => {
    if ((value.status === 'resolved' || value.status === 'dismissed') && !value.resolutionNotes) {
      context.addIssue({
        code: 'custom',
        path: ['resolutionNotes'],
        message: 'Resolution notes are required when closing a report',
      });
    }
  });

export type AbuseReportReason = z.infer<typeof abuseReportReasonSchema>;
export type AbuseReportStatus = z.infer<typeof abuseReportStatusSchema>;
export type CreateAbuseReportInput = z.infer<typeof createAbuseReportSchema>;
export type AbuseReportReceipt = z.infer<typeof abuseReportReceiptSchema>;
export type AbuseReportLink = z.infer<typeof abuseReportLinkSchema>;
export type AbuseReportWorkspace = z.infer<typeof abuseReportWorkspaceSchema>;
export type AbuseReport = z.infer<typeof abuseReportSchema>;
export type AbuseReportListQuery = z.infer<typeof abuseReportListQuerySchema>;
export type AbuseReportListPage = z.infer<typeof abuseReportListPageSchema>;
export type UpdateAbuseReportInput = z.infer<typeof updateAbuseReportSchema>;
