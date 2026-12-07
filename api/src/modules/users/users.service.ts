import * as argon2 from 'argon2';
import type { Pool } from 'pg';
import { EmailAlreadyRegistered } from './users.errors.js';
import { insertCustomer } from './users.repository.js';

export async function registerCustomer(
    db: Pool,
    email: string,
    password: string,
) {
    const passwordHash = await argon2.hash(password, {
        type: argon2.argon2id,
    });

    try {
        return await insertCustomer(db, email, passwordHash);
    } catch (error) {
        if (
            error instanceof Error &&
            'code' in error &&
            error.code === '23505' &&
            'constraint' in error &&
            error.constraint === 'users_email_key'
        ) {
            throw new EmailAlreadyRegistered();
        }

        throw error;
    }
}