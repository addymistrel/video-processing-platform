import type { CreateDatabaseOptions, Database, DatabaseHandle } from './client.js';
import { createDatabase } from './client.js';

import { MIGRATIONS_FOLDER, runMigrations } from './migrate.js';

import * as schema from './schema/index.js';

export * from './schema/index.js';

export { createDatabase, MIGRATIONS_FOLDER, runMigrations, schema };

export type { CreateDatabaseOptions, Database, DatabaseHandle };
