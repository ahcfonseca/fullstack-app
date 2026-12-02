import type { RequestHandler } from 'express';
import type { Pool } from 'pg';
import { findUserProfileById } from './users.repository.js';

export function createUsersController(db: Pool) {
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

  return { me };
}
