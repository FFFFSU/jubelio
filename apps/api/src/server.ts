import Fastify from 'fastify';

// Placeholder until Phase 2 adds buildApp() with routes and the error handler.
const app = Fastify({ logger: true });
const port = Number(process.env.API_PORT ?? 4000);

await app.listen({ port, host: '0.0.0.0' });
