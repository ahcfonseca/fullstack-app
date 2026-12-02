import { createHash, randomBytes } from 'node:crypto';
import type { Pool } from 'pg';
import { verifyPassword } from '../../password.js';
import {
  createSession,
  deleteSessionByTokenHash,
  findLoginAccountByEmail,
} from './auth.repository.js';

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
