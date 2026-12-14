import path from 'node:path';
import { config as loadEnv } from 'dotenv';
import { sql } from 'drizzle-orm';
import { createDatabaseClient } from '../client';

loadEnv({ path: path.resolve(process.cwd(), '../../.env'), quiet: true });
loadEnv({ path: path.resolve(process.cwd(), '.env'), quiet: true });

async function main(): Promise<void> {
  const connectionString = process.env.DATABASE_URL;

  if (!connectionString) {
    throw new Error('DATABASE_URL is required to check the database connection');
  }

  const client = createDatabaseClient({ connectionString, max: 1 });

  try {
    await client.db.execute(sql`select 1`);
    console.log(
      JSON.stringify({
        level: 'info',
        service: '@linkforge/database',
        message: 'database connection ok',
      }),
    );
  } finally {
    await client.close();
  }
}

main().catch((error: unknown) => {
  const cause = error instanceof Error && error.cause instanceof Error ? error.cause : undefined;
  const code =
    (error as NodeJS.ErrnoException | undefined)?.code ??
    (cause as NodeJS.ErrnoException | undefined)?.code;

  console.error(
    JSON.stringify({
      level: 'error',
      service: '@linkforge/database',
      message: error instanceof Error ? error.message || error.name : 'database connection failed',
      ...(cause ? { cause: cause.message || cause.name } : {}),
      ...(code ? { code } : {}),
    }),
  );
  process.exitCode = 1;
});
