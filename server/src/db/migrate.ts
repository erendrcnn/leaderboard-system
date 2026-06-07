// AI-assisted (Cursor): lightweight forward-only migration runner.
// Executes the *.sql files in ./migrations in filename order. Each file is
// written to be idempotent (CREATE ... IF NOT EXISTS) so re-runs are safe.
import { readFile, readdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool, closePool } from './postgres.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const migrationsDir = join(__dirname, 'migrations');

export async function runMigrations(): Promise<void> {
  const files = (await readdir(migrationsDir)).filter((f) => f.endsWith('.sql')).sort();

  for (const file of files) {
    const sql = await readFile(join(migrationsDir, file), 'utf8');

    // bearer:disable javascript_lang_logger_leak
    console.log(`▶ applying migration ${file}`);
    await pool.query(sql);
  }

  // bearer:disable javascript_lang_logger_leak
  console.log(`✅ ${files.length} migration(s) applied`);
}

// Allow running directly: `tsx src/db/migrate.ts`
const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  runMigrations()
    .then(() => closePool())
    .catch((err) => {
      // bearer:disable javascript_lang_logger_leak
      console.error('Migration failed:', err);
      process.exit(1);
    });
}
