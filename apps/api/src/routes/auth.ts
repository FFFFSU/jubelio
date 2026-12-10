import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Db } from '../db';
import { AppError } from '../errors';
import * as sql from '../sql/auth';

export const SESSION_COOKIE = 'session';
const SESSION_DAYS = 7;
// Hashed when the email is unknown, so both failure paths take about as long.
const DUMMY_HASH = `scrypt$${'0'.repeat(32)}$${'0'.repeat(128)}`;

declare module 'fastify' {
  interface FastifyRequest {
    user: sql.User | null;
  }
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function verifyPassword(password: string, stored: string): boolean {
  const [scheme, salt, key] = stored.split('$');
  if (scheme !== 'scrypt' || !salt || !key) return false;
  const expected = Buffer.from(key, 'hex');
  return timingSafeEqual(scryptSync(password, salt, expected.length), expected);
}

// Paths under /api that work without a session.
const PUBLIC_PATHS = new Set(['/api/auth/login', '/api/auth/logout']);

export function authRoutes(app: FastifyInstance, db: Db) {
  app.decorateRequest('user', null);

  // Every /api route requires a valid session, except the public ones above.
  app.addHook('onRequest', async (req: FastifyRequest) => {
    if (PUBLIC_PATHS.has(req.routeOptions.url ?? '')) return;
    const token = req.cookies[SESSION_COOKIE];
    req.user = token ? await sql.findSessionUser(db, hashToken(token)) : null;
    if (!req.user) throw new AppError(401, 'UNAUTHORIZED', 'Please log in.');
  });

  app.post<{ Body: { email: string; password: string } }>(
    '/auth/login',
    {
      schema: {
        body: {
          type: 'object',
          required: ['email', 'password'],
          additionalProperties: false,
          properties: {
            email: { type: 'string', minLength: 1, maxLength: 254 },
            password: { type: 'string', minLength: 1, maxLength: 200 },
          },
        },
      },
    },
    async (req, reply) => {
      const user = await sql.findUserByEmail(db, req.body.email.trim());
      const ok = verifyPassword(req.body.password, user?.password_hash ?? DUMMY_HASH);
      if (!user || !ok) {
        throw new AppError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
      }

      const token = randomBytes(32).toString('base64url');
      const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
      await sql.createSession(db, hashToken(token), user.id, expiresAt);
      reply.setCookie(SESSION_COOKIE, token, {
        path: '/',
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        expires: expiresAt,
      });
      return { data: { id: user.id, email: user.email, name: user.name } };
    },
  );

  app.post('/auth/logout', async (req, reply) => {
    const token = req.cookies[SESSION_COOKIE];
    if (token) await sql.deleteSession(db, hashToken(token));
    reply.clearCookie(SESSION_COOKIE, { path: '/' });
    return reply.status(204).send();
  });

  app.get('/auth/me', async (req) => ({ data: req.user }));
}
