import { databaseEnvSchema, loadConfigOrExit } from '@platform/config';

import { createDatabase } from './client.js';
import { runMigrations } from './migrate.js';

async function main(): Promise<void> {
  const config = loadConfigOrExit(databaseEnvSchema);
  const handle = createDatabase({ connectionString: config.DATABASE_URL, poolMax: 1 });

  try {
    await runMigrations(handle.db);
    process.stdout.write('Migrations applied successfully\n');
  } finally {
    await handle.close();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);

  process.stderr.write(`Migration failed: ${message}\n`);
  process.exit(1);
});
