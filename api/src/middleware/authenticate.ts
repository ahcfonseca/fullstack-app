import type { RequestHandler } from 'express';
import type { Pool } from 'pg';
import { findSessionUser } from '../modules/auth/auth.service.js';

export function authenticate(db: Pool): RequestHandler {
    return async (request, response, next) => {
        const authorization = request.get('Authorization');
        const match = /^Bearer ([a-f0-9]{64})$/i.exec(authorization ?? '');

        if (!match) {
            response.status(401).json({
                error: 'Authentication required.',
            });
            return;
        }

        const user = await findSessionUser(db, match[1]);

        if (!user) {
            response.status(401).json({
                error: 'Invalid or expired session.',
            });
            return;
        }

        response.locals.user = user;
        next();
    };
}

export const requireAdmin: RequestHandler = (
    _request,
    response,
    next,
) => {
    if (response.locals.user.role !== 'admin') {
        response.status(403).json({
            error: 'Admin access required.',
        });
        return;
    }

    next();
};

