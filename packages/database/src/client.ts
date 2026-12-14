import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema';

export type Database = NodePgDatabase<typeof schema>;

export interface CreateDatabaseClientOptions {
  connectionString: string;
  max?: number;
}

export interface DatabaseClient {
  db: Database;
  pool: Pool;
  close: () => Promise<void>;
}

export function createDatabaseClient({
  connectionString,
  max = 10,
}: CreateDatabaseClientOptions): DatabaseClient {
  const pool = new Pool({ connectionString, max });
  const db = drizzle(pool, { schema });

  return {
    db,
    pool,
    close: () => pool.end(),
  };
}
