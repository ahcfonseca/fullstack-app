import type { RequestHandler } from 'express';
import type { Pool } from 'pg';
import { z } from 'zod';
import { findProfile, updateProfile } from './profile.repository.js';
const profileSchema = z.object({
    email: z.string().trim().toLowerCase().email().max(254),
    displayName: z.string().trim().max(100),
});
export function createProfileController(db: Pool) {
    const get: RequestHandler = async (_request, response) => {
        response.json(await findProfile(db, response.locals.user.id));
    };
    const update: RequestHandler = async (request, response) => {
        const parsed = profileSchema.safeParse(request.body);
        if (!parsed.success) {
            response.status(400).json({ error: 'Invalid profile data.' });
            return;
        }
        try {
            response.json(await updateProfile(db, response.locals.user.id, parsed.data.email, parsed.data.displayName));
        }
        catch (error) {
            if (error instanceof Error && 'code' in error && error.code === '23505') {
                response.status(409).json({ error: 'Email already registered.' });
                return;
            }
            throw error;
        }
    };
    return { get, update };
}
