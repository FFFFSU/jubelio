import type { InjectOptions } from 'fastify';
import { afterAll, beforeAll, beforeEach } from 'vitest';
import { buildApp } from '../src/app';
import { createDb } from '../src/db';
import { hashToken, SESSION_COOKIE } from '../src/routes/auth';

const TEST_TOKEN = 'test-session-token';

export function useTestApp() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url)
    throw new Error('TEST_DATABASE_URL is not set. Run tests with `pnpm test` from the repo root.');
  const db = createDb(url);
  const app = buildApp(db, { logger: false });

  // A session for the demo user seeded by migration 003, so `inject` passes the auth hook.
  beforeAll(() =>
    db.none(
      `INSERT INTO sessions (token_hash, user_id, expires_at)
       SELECT $1, id, now() + interval '1 day' FROM users WHERE email = 'demo@example.com'
       ON CONFLICT (token_hash) DO UPDATE SET expires_at = EXCLUDED.expires_at`,
      [hashToken(TEST_TOKEN)],
    ),
  );
  beforeEach(() => db.none('TRUNCATE products, adjustment_transactions RESTART IDENTITY CASCADE'));
  afterAll(async () => {
    await app.close();
    await db.$pool.end();
  });

  // app.inject as the logged-in demo user. Use app.inject directly for anonymous requests.
  const inject = (opts: InjectOptions) =>
    app.inject({ ...opts, cookies: { [SESSION_COOKIE]: TEST_TOKEN, ...opts.cookies } });

  return { app, db, inject };
}

export const sampleProduct = {
  sku: 'LAMP-1',
  title: 'Desk Lamp',
  image: 'https://example.com/lamp.png',
  price: 19.99,
  description: 'Warm light',
};
