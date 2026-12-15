import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  API_PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.url(),
  REDIS_URL: z.url(),
  WEB_ORIGIN: z.url().default('http://localhost:3000'),
  BETTER_AUTH_URL: z.url(),
  BETTER_AUTH_SECRET: z.string().min(32, 'must be at least 32 characters'),
  PLATFORM_DOMAIN: z
    .string()
    .trim()
    .toLowerCase()
    .regex(
      /^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/,
      'must be a lowercase hostname without a protocol or port',
    )
    .max(253)
    .default('localhost'),
  PLATFORM_URL: z.url().optional(),
  REDIRECT_CACHE_TTL_SECONDS: z.coerce.number().int().min(1).max(3600).default(60),
});

export type ApiEnv = z.infer<typeof envSchema>;

export function validateEnv(raw: Record<string, unknown>): ApiEnv {
  const parsed = envSchema.safeParse(raw);

  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || 'environment'}: ${issue.message}`)
      .join('; ');

    throw new Error(`Invalid API environment: ${issues}`);
  }

  return parsed.data;
}
