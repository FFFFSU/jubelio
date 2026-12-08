import { buildApp } from './app';
import { createDb } from './db';

const url = process.env.DATABASE_URL;
if (!url)
  throw new Error('DATABASE_URL is not set. Start the API with `pnpm dev` from the repo root.');

const app = buildApp(createDb(url));
await app.listen({ port: Number(process.env.API_PORT ?? 4000), host: '0.0.0.0' });
