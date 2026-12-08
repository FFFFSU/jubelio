import { afterAll, beforeEach } from 'vitest';
import { buildApp } from '../src/app';
import { createDb } from '../src/db';

export function useTestApp() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url)
    throw new Error('TEST_DATABASE_URL is not set. Run tests with `pnpm test` from the repo root.');
  const db = createDb(url);
  const app = buildApp(db, { logger: false });

  beforeEach(() => db.none('TRUNCATE products, adjustment_transactions RESTART IDENTITY CASCADE'));
  afterAll(async () => {
    await app.close();
    await db.$pool.end();
  });

  return { app, db };
}

export const sampleProduct = {
  sku: 'LAMP-1',
  title: 'Desk Lamp',
  image: 'https://example.com/lamp.png',
  price: 19.99,
  description: 'Warm light',
};
