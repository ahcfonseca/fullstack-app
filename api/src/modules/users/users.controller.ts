import type { RequestHandler } from 'express';
import { isIP } from 'node:net';
import type { Pool } from 'pg';
import { checkRegistrationLimit } from './registration-attempts.js';
import { EmailAlreadyRegistered } from './users.errors.js';
import { findUserProfileById } from './users.repository.js';
import { registerUserSchema } from './users.schema.js';
import { registerCustomer } from './users.service.js';

type UsersControllerOptions = {
  requireRegistrationOrigin: boolean;
};

export function createUsersController(
  db: Pool,
  options: UsersControllerOptions,
) {
  const register: RequestHandler = async (request, response) => {
    const parsed = registerUserSchema.safeParse(request.body);

    const origin = request.get('X-Registration-Origin');

    if (options.requireRegistrationOrigin) {
      if (!origin) {
        response.status(400).json({
          error: 'Registration origin is required.',
        });
        return;
      }

      if (isIP(origin) === 0) {
        response.status(400).json({
          error: 'Invalid registration origin.',
        });
        return;
      }

      const limit = await checkRegistrationLimit(db, origin);

      if (!limit.allowed) {
        response.set('Retry-After', String(limit.retryAfter));
        response.status(429).json({
          error: 'Too many registration attempts. Please try again later.',
        });
        return;
      }
    }

    if (!parsed.success) {
      response.status(400).json({
        error: 'Invalid registration data.',
      });
      return;
    }

    try {
      const user = await registerCustomer(
        db,
        parsed.data.email,
        parsed.data.password,
      );

      response.status(201).json(user);
    } catch (error) {
      if (error instanceof EmailAlreadyRegistered) {
        response.status(409).json({
          error: error.message,
        });
        return;
      }

      throw error;
    }
  };

  const me: RequestHandler = async (_request, response) => {
    const user = await findUserProfileById(db, response.locals.user.id);

    if (!user) {
      response.status(401).json({
        error: 'Invalid or expired session.',
      });
      return;
    }

    response.json(user);
  };

  return { me, register };
}
