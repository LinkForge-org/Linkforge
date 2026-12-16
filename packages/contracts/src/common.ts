import { z } from 'zod';

export const apiErrorSchema = z.object({
  code: z.string().min(1),
  message: z.string().min(1),
  details: z.unknown().optional(),
  requestId: z.string().optional(),
});

export const apiErrorEnvelopeSchema = z.object({
  error: apiErrorSchema,
});

export const apiSuccessEnvelopeSchema = z.object({
  data: z.unknown(),
  meta: z.record(z.string(), z.unknown()).optional(),
});

export function apiResponseSchema<T extends z.ZodType>(data: T) {
  return z.object({
    data,
    meta: z.record(z.string(), z.unknown()).optional(),
  });
}

export const cursorPaginationQuerySchema = z.object({
  cursor: z.string().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const healthStatusSchema = z.object({
  status: z.literal('ok'),
  service: z.string().min(1),
  version: z.string().min(1),
  timestamp: z.string().min(1),
});

export const readinessStatusSchema = z.object({
  status: z.enum(['ready', 'not_ready']),
  service: z.string().min(1),
  version: z.string().min(1),
  timestamp: z.string().min(1),
  checks: z.object({
    database: z.enum(['ok', 'error']),
  }),
});

export type ApiError = z.infer<typeof apiErrorSchema>;
export type ApiErrorEnvelope = z.infer<typeof apiErrorEnvelopeSchema>;
export type CursorPaginationQuery = z.infer<typeof cursorPaginationQuerySchema>;
export type HealthStatus = z.infer<typeof healthStatusSchema>;
export type ReadinessStatus = z.infer<typeof readinessStatusSchema>;
