'use server';

import { registerCustomer } from '@/lib/api/users';
import { redirect } from 'next/navigation';
import { registerSchema } from './register.schema';

export type RegisterState = {
    error?: string;
};

export async function registerAction(
    _previousState: RegisterState,
    formData: FormData,
): Promise<RegisterState> {
    const parsed = registerSchema.safeParse({
        email: formData.get('email'),
        password: formData.get('password'),
    });

    if (!parsed.success) {
        return {
            error: 'Enter a valid email and a password between 15 and 128 characters.',
        };
    }

    let result;

    try {
        result = await registerCustomer(parsed.data);
    } catch {
        return {
            error: 'Unable to create your account. Please try again later.',
        };
    }

    if (result.status === 'email-already-registered') {
        return {
            error: 'Email already registered.',
        };
    }

    if (result.status === 'invalid-data') {
        return {
            error: 'Invalid registration data.',
        };
    }

    if (result.status === 'rate-limited') {
        return {
            error: 'Too many registration attempts. Please try again later.',
        };
    }

    redirect('/login');
}