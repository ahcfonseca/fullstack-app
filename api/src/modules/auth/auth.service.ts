import { createHash, randomBytes } from 'node:crypto';
import type { Pool } from 'pg';
import { verifyPassword } from './password.js';
import { consumeLoginAttempt } from './login-attempts.js';
import { consumeLoginOriginAttempt } from './login-origin-attempts.js';
import {
  createSession,
  deleteSessionByTokenHash,
  findLoginAccountByEmail,
  findUserByActiveSession,
  resetLoginAttempts,
} from './auth.repository.js';

type SignInResult =
  | { status: 'rate-limited'; retryAfter: number }
  | { status: 'invalid-credentials' }
  | { status: 'authenticated'; token: string };

export async function signIn(
  db: Pool,
  credentials: { email: string; password: string },
  origin?: string,
): Promise<SignInResult> {
  if (origin) {
    const attempt = await consumeLoginOriginAttempt(db, origin);
    if (!attempt.allowed) {
      return { status: 'rate-limited', retryAfter: attempt.retryAfter };
    }
  }

  const attempt = await consumeLoginAttempt(db, credentials.email);
  if (!attempt.allowed) {
    return { status: 'rate-limited', retryAfter: attempt.retryAfter };
  }

  const user = await authenticateAccount(db, credentials.email, credentials.password);
  if (!user) {
    return { status: 'invalid-credentials' };
  }

  await resetLoginAttempts(db, attempt.accountKey, attempt.expiresAt);
  const token = await issueSession(db, user.id);
  return { status: 'authenticated', token };
}

export async function findSessionUser(db: Pool, token: string) {
  const tokenHash = createHash('sha256').update(token).digest('hex');
  return findUserByActiveSession(db, tokenHash);
}

export async function authenticateAccount(
  db: Pool,
  email: string,
  password: string,
): Promise<{ id: number } | null> {
  const user = await findLoginAccountByEmail(db, email);
  const passwordMatches = await verifyPassword(user?.password_hash, password);

  if (!user || !passwordMatches) {
    return null;
  }

  return { id: user.id };
}

export async function issueSession(db: Pool, userId: number): Promise<string> {
  const token = randomBytes(32).toString('hex');
  const tokenHash = createHash('sha256').update(token).digest('hex');
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

  await createSession(db, tokenHash, userId, expiresAt);

  return token;
}

export async function revokeSession(db: Pool, token: string): Promise<void> {
  const tokenHash = createHash('sha256').update(token).digest('hex');

  await deleteSessionByTokenHash(db, tokenHash);
}
