import { drizzleAdapter } from '@better-auth/drizzle-adapter';
import type { Database } from '@linkforge/database';
import { authSchema } from '@linkforge/database/schema';
import { betterAuth, type User } from 'better-auth';

export type AuthEmailUser = Pick<User, 'id' | 'email' | 'name'>;

export interface AuthEmailPayload {
  user: AuthEmailUser;
  url: string;
  token: string;
}

export interface AuthConfig {
  secret: string;
  baseURL: string;
  trustedOrigins?: string[];
  requireEmailVerification?: boolean;
  sendVerificationEmail?: (data: AuthEmailPayload) => Promise<void>;
  sendResetPassword?: (data: AuthEmailPayload) => Promise<void>;
  onUserCreated?: (user: AuthEmailUser) => Promise<void>;
}

export function createAuth(db: Database, config: AuthConfig) {
  return betterAuth({
    database: drizzleAdapter(db, {
      provider: 'pg',
      schema: authSchema,
    }),
    secret: config.secret,
    baseURL: config.baseURL,
    basePath: '/api/auth',
    trustedOrigins: config.trustedOrigins,
    session: {
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 24,
    },
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: config.requireEmailVerification ?? true,
      minPasswordLength: 10,
      maxPasswordLength: 128,
      sendResetPassword: config.sendResetPassword,
    },
    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: true,
      sendVerificationEmail: config.sendVerificationEmail,
    },
    databaseHooks: {
      user: {
        create: {
          after: async (createdUser) => {
            await config.onUserCreated?.({
              id: createdUser.id,
              email: createdUser.email,
              name: createdUser.name,
            });
          },
        },
      },
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;
