import path from 'node:path';
import { drizzleAdapter } from '@better-auth/drizzle-adapter';
import { authSchema } from '@linkforge/database/schema';
import { betterAuth } from 'better-auth';
import { config as loadEnv } from 'dotenv';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

loadEnv({ path: path.resolve(process.cwd(), '../../.env'), quiet: true });
loadEnv({ path: path.resolve(process.cwd(), '.env'), quiet: true });

const databaseUrl =
  process.env.DATABASE_URL ?? 'postgres://linkforge:linkforge@localhost:5432/linkforge';
const secret = process.env.BETTER_AUTH_SECRET ?? 'linkforge-schema-generation-only-secret';
const baseURL = process.env.BETTER_AUTH_URL ?? 'http://localhost:4000';

const pool = new Pool({ connectionString: databaseUrl });
const db = drizzle(pool);

export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: 'pg', schema: authSchema }),
  secret,
  baseURL,
  emailAndPassword: { enabled: true },
  trustedOrigins: [process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'],
});
