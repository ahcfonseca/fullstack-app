import type { Pool } from 'pg';

type LoginAccount = {
  id: number;
  password_hash: string;
};

type SessionUser = {
  id: number;
  role: 'customer' | 'admin';
};

export async function findUserByActiveSession(
  db: Pool,
  tokenHash: string,
): Promise<SessionUser | undefined> {
  const result = await db.query<SessionUser>(
    `SELECT users.id, users.role
     FROM sessions
     JOIN users ON users.id = sessions.user_id
     WHERE sessions.token_hash = $1
       AND sessions.expires_at > CURRENT_TIMESTAMP`,
    [tokenHash],
  );

  return result.rows[0];
}

export async function findLoginAccountByEmail(
  db: Pool,
  email: string,
): Promise<LoginAccount | undefined> {
  const result = await db.query<LoginAccount>(
    `SELECT id, password_hash
     FROM users
     WHERE email = $1`,
    [email],
  );

  return result.rows[0];
}

export async function createSession(
  db: Pool,
  tokenHash: string,
  userId: number,
  expiresAt: Date,
): Promise<void> {
  await db.query(
    `INSERT INTO sessions (token_hash, user_id, expires_at)
     VALUES ($1, $2, $3)`,
    [tokenHash, userId, expiresAt],
  );
}

export async function deleteSessionByTokenHash(
  db: Pool,
  tokenHash: string,
): Promise<void> {
  await db.query(
    'DELETE FROM sessions WHERE token_hash = $1',
    [tokenHash],
  );
}

export async function resetLoginAttempts(
  db: Pool,
  accountKey: string,
  expiresAt: string,
): Promise<void> {
  await db.query(
    `DELETE FROM login_attempts
     WHERE account_key = $1 AND expires_at = $2`,
    [accountKey, expiresAt],
  );
}
