import { z } from 'zod';

export const auditLogSchema = z.object({
  id: z.uuid(),
  workspaceId: z.uuid().nullable(),
  actorUserId: z.string().nullable(),
  action: z.string().min(1),
  resourceType: z.string().min(1),
  resourceId: z.string().nullable(),
  metadata: z.record(z.string(), z.unknown()),
  ipHash: z.string().nullable(),
  createdAt: z.string().min(1),
});

export const auditLogListQuerySchema = z.object({
  action: z.string().trim().min(1).max(100).optional(),
  cursor: z.string().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

export const auditLogListPageSchema = z.object({
  data: z.array(auditLogSchema),
  meta: z.object({
    nextCursor: z.string().nullable(),
    total: z.number().int().nonnegative(),
  }),
});

export type AuditLog = z.infer<typeof auditLogSchema>;
export type AuditLogListQuery = z.infer<typeof auditLogListQuerySchema>;
export type AuditLogListPage = z.infer<typeof auditLogListPageSchema>;
