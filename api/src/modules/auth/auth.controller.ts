import type { RequestHandler } from 'express';
import { isIP } from 'node:net';
import type { Pool } from 'pg';
import { loginSchema } from './auth.schema.js';
import { revokeSession, signIn } from './auth.service.js';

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

    const result = await signIn(
      db,
      parsed.data,
      options.requireLoginOrigin ? loginOrigin : undefined,
    );

    if (result.status === 'rate-limited') {
      response.set('Retry-After', String(result.retryAfter));
      response.status(429).json({
        error: 'Too many login attempts. Please try again later.',
      });
      return;
    }

    if (result.status === 'invalid-credentials') {
      response.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    response.json({ token: result.token });
  };

  const logout: RequestHandler = async (request, response) => {
    const authorization = request.get('Authorization')!;
    const token = authorization.slice('Bearer '.length);

    await revokeSession(db, token);

    response.status(204).send();
  };

  return { login, logout };
}
