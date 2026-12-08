import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import pgPromise from 'pg-promise';

const MIGRATIONS_DIR = join(import.meta.dirname, '../apps/api/migrations');
const pgp = pgPromise();

// Applies every not-yet-applied .sql file in name order, each in its own transaction.
export async function migrate(url: string): Promise<void> {
  const db = pgp(url);
  try {
    await db.none(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version    text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      )`);
    const applied = new Set(
      await db.map(
        'SELECT version FROM schema_migrations',
        [],
        (r: { version: string }) => r.version,
      ),
    );
    const files = (await readdir(MIGRATIONS_DIR)).filter((f) => f.endsWith('.sql')).sort();
    const pending = files.filter((f) => !applied.has(f));

    for (const file of pending) {
      const sql = await readFile(join(MIGRATIONS_DIR, file), 'utf8');
      await db.tx(async (t) => {
        await t.none(sql);
        await t.none('INSERT INTO schema_migrations (version) VALUES ($1)', [file]);
      });
      console.log(`  applied ${file}`);
    }
    const dbName = new URL(url).pathname.slice(1);
    console.log(
      `  ${dbName}: ${pending.length ? `${pending.length} migration(s) applied` : 'up to date'}`,
    );
  } finally {
    await db.$pool.end();
  }
}

export function closeMigrator(): void {
  pgp.end();
}
