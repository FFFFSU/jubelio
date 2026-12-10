import { describe, expect, it } from 'vitest';
import { verifyPassword } from '../src/routes/auth';
import { useTestApp } from './helpers';

const { app, db, inject } = useTestApp();

const login = (payload: object) => app.inject({ method: 'POST', url: '/api/auth/login', payload });

function sessionCookie(res: { cookies: { name: string; value: string }[] }) {
  return res.cookies.find((c) => c.name === 'session');
}

describe('auth', () => {
  it('rejects API requests without a session', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/products' });
    expect(res.statusCode).toBe(401);
    expect(res.json().error.code).toBe('UNAUTHORIZED');
  });

  it('rejects an unknown or expired session', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      cookies: { session: 'not-a-real-token' },
    });
    expect(res.statusCode).toBe(401);
  });

  it('logs in, returns the user and sets an httpOnly cookie', async () => {
    const res = await login({ email: 'Demo@Example.com', password: 'demo1234' });
    expect(res.statusCode).toBe(200);
    expect(res.json().data).toEqual({
      id: expect.any(Number),
      email: 'demo@example.com',
      name: 'Demo User',
    });
    const cookie = sessionCookie(res);
    expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'Lax', path: '/' });

    const me = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      cookies: { session: cookie!.value },
    });
    expect(me.statusCode).toBe(200);
    expect(me.json().data.email).toBe('demo@example.com');
  });

  it('rejects a wrong password and an unknown email the same way', async () => {
    for (const body of [
      { email: 'demo@example.com', password: 'wrong' },
      { email: 'nobody@example.com', password: 'demo1234' },
    ]) {
      const res = await login(body);
      expect(res.statusCode).toBe(401);
      expect(res.json().error.code).toBe('INVALID_CREDENTIALS');
      expect(sessionCookie(res)).toBeUndefined();
    }
  });

  it('validates the login body', async () => {
    const res = await login({ email: 'demo@example.com' });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.details.fields).toEqual({
      password: { code: 'REQUIRED', message: 'is required' },
    });
  });

  it('logs out: deletes the session and clears the cookie', async () => {
    const token = sessionCookie(
      await login({ email: 'demo@example.com', password: 'demo1234' }),
    )!.value;
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/logout',
      cookies: { session: token },
    });
    expect(res.statusCode).toBe(204);
    expect(sessionCookie(res)?.value).toBe('');

    const me = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      cookies: { session: token },
    });
    expect(me.statusCode).toBe(401);
  });

  it('lets the test helper act as the demo user', async () => {
    expect((await inject({ method: 'GET', url: '/api/auth/me' })).json().data.name).toBe(
      'Demo User',
    );
  });

  it('verifies scrypt hashes and rejects malformed ones', async () => {
    const { password_hash } = await db.one<{ password_hash: string }>(
      "SELECT password_hash FROM users WHERE email = 'demo@example.com'",
    );
    expect(verifyPassword('demo1234', password_hash)).toBe(true);
    expect(verifyPassword('demo1235', password_hash)).toBe(false);
    expect(verifyPassword('demo1234', 'bcrypt$x$y')).toBe(false);
  });
});
