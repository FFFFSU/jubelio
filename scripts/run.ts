// Entry for `pnpm dev | test | db:migrate | db:reset`.
import { spawnSync, spawn } from 'node:child_process';
import { copyFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import pgPromise from 'pg-promise';
import { migrate, closeMigrator } from './migrate';

const ROOT = join(import.meta.dirname, '..');
const pgp = pgPromise();

function fail(message: string): never {
  console.error(`\n✖ ${message}\n`);
  process.exit(1);
}

function loadEnv(): void {
  const envPath = join(ROOT, '.env');
  if (!existsSync(envPath)) {
    copyFileSync(join(ROOT, '.env.example'), envPath);
    console.log('• created .env from .env.example');
  }
  process.loadEnvFile(envPath);
}

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) fail(`${name} is not set. Add it to .env (see .env.example).`);
  return value;
}

function startPostgres(): void {
  if (spawnSync('docker', ['info'], { stdio: 'ignore' }).status !== 0) {
    fail('Docker is not running. Start Docker Desktop (or the Docker daemon) and try again.');
  }
  console.log('• starting postgres and waiting until it is healthy...');
  const up = spawnSync('docker', ['compose', 'up', '-d', '--wait', '--wait-timeout', '60'], {
    cwd: ROOT,
    stdio: 'inherit',
  });
  if (up.status !== 0) {
    fail('Postgres did not become ready within 60s. Check `docker compose logs postgres`.');
  }
}

// Runs `fn` against the server's maintenance db, since a db cannot create/drop itself.
async function withAdmin(
  url: string,
  fn: (db: pgPromise.IDatabase<object>, name: string) => Promise<void>,
) {
  const parsed = new URL(url);
  const name = decodeURIComponent(parsed.pathname.slice(1));
  parsed.pathname = '/postgres';
  const db = pgp(parsed.toString());
  try {
    await fn(db, name);
  } finally {
    await db.$pool.end();
  }
}

async function createDatabase(url: string): Promise<void> {
  await withAdmin(url, async (db, name) => {
    const exists = await db.oneOrNone('SELECT 1 FROM pg_database WHERE datname = $1', [name]);
    if (!exists) {
      await db.none('CREATE DATABASE $1:name', [name]);
      console.log(`• created database ${name}`);
    }
  });
}

async function dropDatabase(url: string): Promise<void> {
  await withAdmin(url, async (db, name) => {
    await db.none('DROP DATABASE IF EXISTS $1:name WITH (FORCE)', [name]);
    console.log(`• dropped database ${name}`);
  });
}

async function setup(reset: boolean): Promise<void> {
  const urls = [requireEnv('DATABASE_URL'), requireEnv('TEST_DATABASE_URL')];
  startPostgres();
  for (const url of urls) {
    if (reset) await dropDatabase(url);
    await createDatabase(url);
  }
  console.log('• running migrations');
  for (const url of urls) await migrate(url);
  closeMigrator();
  pgp.end();
}

function runPnpm(args: string[]): void {
  const child = spawn('pnpm', args, { cwd: ROOT, stdio: 'inherit' });
  child.on('exit', (code) => process.exit(code ?? 1));
}

const command = process.argv[2];
loadEnv();

try {
  switch (command) {
    case 'dev':
      await setup(false);
      runPnpm(['-r', '--parallel', 'run', 'dev']);
      break;
    case 'test':
      await setup(false);
      runPnpm(['-r', '--if-present', 'run', 'test']);
      break;
    case 'migrate':
      await setup(false);
      break;
    case 'reset':
      if (process.env.NODE_ENV === 'production')
        fail('db:reset is dev-only and refuses to run in production.');
      await setup(true);
      break;
    default:
      fail(`Unknown command "${command}". Use dev | test | migrate | reset.`);
  }
} catch (err) {
  fail(err instanceof Error ? err.message : String(err));
}
