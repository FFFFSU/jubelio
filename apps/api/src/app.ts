import cors from '@fastify/cors';
import Fastify from 'fastify';
import type { Db } from './db';
import { errorHandler, notFoundHandler } from './errors';
import { adjustmentRoutes } from './routes/adjustments';
import { productRoutes } from './routes/products';

export function buildApp(db: Db, { logger = true }: { logger?: boolean } = {}) {
  const app = Fastify({
    logger,
    // Reject unknown body fields instead of silently stripping them; report every invalid field.
    ajv: { customOptions: { removeAdditional: false, allErrors: true } },
  });

  // shortcut: any origin is allowed (no auth, no cookies); pin it to the web origin before going public.
  app.register(cors, { origin: true, methods: ['GET', 'POST', 'PUT', 'DELETE'] });
  app.setErrorHandler(errorHandler);
  app.setNotFoundHandler(notFoundHandler);
  app.register(
    async (api) => {
      productRoutes(api, db);
      adjustmentRoutes(api, db);
    },
    { prefix: '/api' },
  );

  return app;
}
