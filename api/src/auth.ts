import { createHash } from 'node:crypto';
import type { RequestHandler } from 'express';
import type { Pool } from 'pg';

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

        const tokenHash = createHash('sha256')
            .update(match[1])
            .digest('hex');

        const result = await db.query<{
            id: number;
            role: 'customer' | 'admin';
        }>(
            `SELECT users.id, users.role
       FROM sessions
       JOIN users ON users.id = sessions.user_id
       WHERE sessions.token_hash = $1
         AND sessions.expires_at > CURRENT_TIMESTAMP`,
            [tokenHash],
        );

        const user = result.rows[0];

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

