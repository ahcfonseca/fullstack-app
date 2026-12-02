import type { RequestHandler } from 'express';
import { isIP } from 'node:net';
import type { Pool } from 'pg';
import { consumeLoginAttempt } from '../../login-attempts.js';
import { consumeLoginOriginAttempt } from '../../login-origin-attempts.js';
import { resetLoginAttempts } from './auth.repository.js';
import { loginSchema } from './auth.schema.js';
import { authenticateAccount, issueSession, revokeSession } from './auth.service.js';

type AuthControllerOptions = {
  requireLoginOrigin: boolean;
};

export function createAuthController(db: Pool, options: AuthControllerOptions) {
  const login: RequestHandler = async (request, response) => {
    const loginOrigin = request.get('X-Login-Origin');

    if (options.requireLoginOrigin) {
      if (!loginOrigin) {
        response.status(400).json({ error: 'Login origin is required.' });
        return;
      }

      if (isIP(loginOrigin) === 0) {
        response.status(400).json({ error: 'Invalid login origin.' });
        return;
      }
    }

    const parsed = loginSchema.safeParse(request.body);

    if (!parsed.success) {
      response.status(400).json({ error: 'Invalid login data.' });
      return;
    }

    const { email, password } = parsed.data;

    if (options.requireLoginOrigin && loginOrigin) {
      const originAttempt = await consumeLoginOriginAttempt(db, loginOrigin);

      if (!originAttempt.allowed) {
        response.set('Retry-After', String(originAttempt.retryAfter));
        response.status(429).json({
          error: 'Too many login attempts. Please try again later.',
        });
        return;
      }
    }

    const attempt = await consumeLoginAttempt(db, email);

    if (!attempt.allowed) {
      response.set('Retry-After', String(attempt.retryAfter));
      response.status(429).json({
        error: 'Too many login attempts. Please try again later.',
      });
      return;
    }

    const user = await authenticateAccount(db, email, password);

    if (!user) {
      response.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    await resetLoginAttempts(db, attempt.accountKey, attempt.expiresAt);

    const token = await issueSession(db, user.id);
    response.json({ token });
  };

  const logout: RequestHandler = async (request, response) => {
    const authorization = request.get('Authorization')!;
    const token = authorization.slice('Bearer '.length);

    await revokeSession(db, token);

    response.status(204).send();
  };

  return { login, logout };
}
