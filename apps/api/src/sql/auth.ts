import type { Db } from '../db';

export interface User {
  id: number;
  email: string;
  name: string;
}

export function findUserByEmail(db: Db, email: string) {
  return db.oneOrNone<User & { password_hash: string }>(
    'SELECT id, email, name, password_hash FROM users WHERE lower(email) = lower($1)',
    [email],
  );
}

export function createSession(db: Db, tokenHash: string, userId: number, expiresAt: Date) {
  return db.none('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)', [
    tokenHash,
    userId,
    expiresAt,
  ]);
}

export function findSessionUser(db: Db, tokenHash: string) {
  return db.oneOrNone<User>(
    `SELECT u.id, u.email, u.name
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [tokenHash],
  );
}

export function deleteSession(db: Db, tokenHash: string) {
  return db.none('DELETE FROM sessions WHERE token_hash = $1', [tokenHash]);
}
