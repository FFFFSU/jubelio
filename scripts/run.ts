// Entry for `pnpm dev | test | db:migrate | db:reset`.
import { spawnSync, spawn } from 'node:child_process';
import { copyFileSync, existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { delimiter, join } from 'node:path';
import { createInterface } from 'node:readline';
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

const DEV_APPS = [
  { name: 'api', dir: 'apps/api', color: 36, port: () => Number(process.env.API_PORT ?? 4000) },
  { name: 'web', dir: 'apps/web', color: 35, port: () => 3000 },
];

function isPortFree(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const server = createServer()
      .once('error', () => resolve(false))
      .once('listening', () => server.close(() => resolve(true)));
    // IPv4 wildcard: on macOS an IPv6 bind succeeds even while the API holds 0.0.0.0:port.
    server.listen(port, '0.0.0.0');
  });
}

// Runs each app's own `dev` script in OUR process group. `pnpm -r --parallel` gives every script
// its own group, so Ctrl-C only reached the servers if pnpm forwarded it, and orphans kept the ports.
async function runDev(): Promise<void> {
  for (const app of DEV_APPS) {
    const port = app.port();
    if (!(await isPortFree(port))) {
      fail(
        `Port ${port} (${app.name}) is already in use. Is another \`pnpm dev\` still running?\n` +
          `  Find it with: lsof -nP -iTCP:${port} -sTCP:LISTEN`,
      );
    }
  }

  const children = DEV_APPS.map((app) => {
    const cwd = join(ROOT, app.dir);
    const script: string = JSON.parse(readFileSync(join(cwd, 'package.json'), 'utf8')).scripts.dev;
    const bins = [join(cwd, 'node_modules/.bin'), join(ROOT, 'node_modules/.bin')];
    const child = spawn(script, {
      cwd,
      shell: true,
      // No stdin: a server that outlives us can never be suspended for reading the terminal.
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, FORCE_COLOR: '1', PATH: [...bins, process.env.PATH].join(delimiter) },
    });
    const prefix = `\x1b[${app.color}m[${app.name}]\x1b[0m `;
    for (const stream of [child.stdout, child.stderr]) {
      createInterface({ input: stream }).on('line', (line) =>
        process.stdout.write(`${prefix}${line}\n`),
      );
    }
    return { app, child };
  });

  let running = children.length;
  let stopping = false;
  let exitCode = 0;
  const stop = (code: number) => {
    exitCode ||= code;
    if (stopping) return;
    stopping = true;
    for (const { child } of children) child.kill('SIGTERM');
    setTimeout(() => children.forEach(({ child }) => child.kill('SIGKILL')), 5000).unref();
  };

  for (const { app, child } of children) {
    child.once('exit', (code, signal) => {
      if (!stopping) {
        console.error(`\n✖ ${app.name} exited (${signal ?? code}); stopping the other app.`);
        stop(1);
      }
      if (--running === 0) process.exit(exitCode);
    });
  }
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.on(signal, () => stop(0));
}

const command = process.argv[2];
loadEnv();

try {
  switch (command) {
    case 'dev':
      await setup(false);
      await runDev();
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
