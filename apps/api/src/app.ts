import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import Fastify from 'fastify';
import type { Db } from './db';
import { errorHandler, notFoundHandler } from './errors';
import { adjustmentRoutes } from './routes/adjustments';
import { authRoutes } from './routes/auth';
import { productRoutes } from './routes/products';

export function buildApp(db: Db, { logger = true }: { logger?: boolean } = {}) {
  const app = Fastify({
    logger,
    // Reject unknown body fields instead of silently stripping them; report every invalid field.
    ajv: { customOptions: { removeAdditional: false, allErrors: true } },
  });

  // credentials: the web app (another port) sends the session cookie. The cookie is SameSite=Lax,
  // so other sites' requests arrive without it and get 401.
  // shortcut: any origin is reflected; pin it to the web origin before going public.
  app.register(cors, {
    origin: true,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
  });
  app.register(cookie);
  app.setErrorHandler(errorHandler);
  app.setNotFoundHandler(notFoundHandler);
  app.register(
    async (api) => {
      authRoutes(api, db);
      productRoutes(api, db);
      adjustmentRoutes(api, db);
    },
    { prefix: '/api' },
  );

  return app;
}
