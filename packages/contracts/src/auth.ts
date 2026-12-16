import { z } from 'zod';

export const authUserSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  email: z.email(),
  emailVerified: z.boolean(),
  image: z.string().nullable().optional(),
  isPlatformAdmin: z.boolean(),
});

export const accountSchema = z.object({
  user: authUserSchema,
});

export type AuthUser = z.infer<typeof authUserSchema>;
export type Account = z.infer<typeof accountSchema>;
