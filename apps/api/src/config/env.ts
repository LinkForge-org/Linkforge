import { z } from 'zod';

const booleanString = (defaultValue: 'true' | 'false') =>
  z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .default(defaultValue)
    .transform((value) => value === true || value === 'true');

const optionalSecret = (minimumLength: number) =>
  z.string().min(minimumLength, `must be at least ${minimumLength} characters`).optional();

const isValidEmailFrom = (value: string) => {
  for (const character of value) {
    const codePoint = character.codePointAt(0) ?? 0;

    if (codePoint <= 0x1f || codePoint === 0x7f) {
      return false;
    }
  }

  const bracketed = /^(.+?)\s*<([^<>]+)>$/.exec(value);

  if (bracketed) {
    const displayName = bracketed[1]?.trim() ?? '';
    const address = bracketed[2]?.trim() ?? '';
    return displayName.length > 0 && z.email().safeParse(address).success;
  }

  return !/[<>]/.test(value) && z.email().safeParse(value.trim()).success;
};

const emailFromSchema = z
  .string()
  .trim()
  .min(3, 'must be a valid sender address')
  .max(320)
  .refine(isValidEmailFrom, 'must be an email address or "Display Name <email@example.com>"');

const envSchema = z
  .object({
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
    TRUST_PROXY: booleanString('false'),
    RATE_LIMIT_ENABLED: booleanString('true'),
    RATE_LIMIT_AUTH_PER_MINUTE: z.coerce.number().int().positive().max(10000).default(60),
    RATE_LIMIT_API_PER_MINUTE: z.coerce.number().int().positive().max(100000).default(300),
    RATE_LIMIT_REDIRECT_PER_MINUTE: z.coerce.number().int().positive().max(100000).default(1200),
    RATE_LIMIT_LINK_CREATE_PER_MINUTE: z.coerce.number().int().positive().max(1000).default(30),
    RATE_LIMIT_ABUSE_PER_10_MINUTES: z.coerce.number().int().positive().max(1000).default(10),
    RATE_LIMIT_INVITE_PER_10_MINUTES: z.coerce.number().int().positive().max(1000).default(20),
    PLATFORM_ADMIN_EMAILS: z
      .string()
      .trim()
      .default('')
      .refine(
        (value) =>
          value.length === 0 ||
          value
            .split(',')
            .every((email) => z.email().safeParse(email.trim().toLowerCase()).success),
        'must be a comma-separated list of valid email addresses',
      ),
    AUDIT_IP_HASH_SECRET: optionalSecret(32),
    METRICS_TOKEN: optionalSecret(16),
    EMAIL_PROVIDER: z.enum(['log', 'resend']).default('log'),
    RESEND_API_KEY: optionalSecret(16),
    EMAIL_FROM: emailFromSchema.optional(),
    EMAIL_REPLY_TO: z.email().max(320).optional(),
    EMAIL_DELIVERY_TIMEOUT_MS: z.coerce.number().int().min(1000).max(30000).default(10000),
  })
  .superRefine((env, context) => {
    if (env.EMAIL_PROVIDER === 'resend') {
      if (!env.RESEND_API_KEY) {
        context.addIssue({
          code: 'custom',
          path: ['RESEND_API_KEY'],
          message: 'is required when EMAIL_PROVIDER is resend',
        });
      }

      if (!env.EMAIL_FROM) {
        context.addIssue({
          code: 'custom',
          path: ['EMAIL_FROM'],
          message: 'is required when EMAIL_PROVIDER is resend',
        });
      }
    }

    if (env.NODE_ENV === 'production' && env.EMAIL_PROVIDER !== 'resend') {
      context.addIssue({
        code: 'custom',
        path: ['EMAIL_PROVIDER'],
        message: 'must be resend when NODE_ENV is production',
      });
    }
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
