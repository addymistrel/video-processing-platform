import { drizzle } from 'drizzle-orm/node-postgres';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';

import * as schema from './schema/index.js';

type Database = NodePgDatabase<typeof schema>;

interface CreateDatabaseOptions {
  readonly connectionString: string;
  readonly poolMax?: number;
}

interface DatabaseHandle {
  readonly db: Database;
  readonly pool: pg.Pool;
  readonly ping: () => Promise<void>;
  readonly close: () => Promise<void>;
}

const DEFAULT_POOL_MAX = 10;
const IDLE_TIMEOUT_MS = 30_000;
const CONNECTION_TIMEOUT_MS = 10_000;

function createDatabase(options: CreateDatabaseOptions): DatabaseHandle {
  const pool = new pg.Pool({
    connectionString: options.connectionString,
    max: options.poolMax ?? DEFAULT_POOL_MAX,
    idleTimeoutMillis: IDLE_TIMEOUT_MS,
    connectionTimeoutMillis: CONNECTION_TIMEOUT_MS,
  });

  // An idle client erroring (e.g. Neon closing a suspended connection) must not crash the process.
  pool.on('error', () => undefined);

  const db = drizzle(pool, { schema });

  return {
    db,
    pool,
    ping: async (): Promise<void> => {
      await pool.query('select 1');
    },
    close: (): Promise<void> => pool.end(),
  };
}

export { createDatabase };

export type { CreateDatabaseOptions, Database, DatabaseHandle };
