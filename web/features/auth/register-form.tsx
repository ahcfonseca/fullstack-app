'use client';

import { Button } from '@/components/ui/button';
import { useActionState } from 'react';
import styles from './login-form.module.css';
import { registerAction, type RegisterState } from './register.action';

const initialState: RegisterState = {};

export function RegisterForm() {
    const [state, formAction, pending] = useActionState(
        registerAction,
        initialState,
    );

    return (
        <form className={styles.form} action={formAction}>
            <div className={styles.field}>
                <label htmlFor="register-email">Email</label>
                <input
                    id="register-email"
                    name="email"
                    type="email"
                    autoComplete="username"
                    maxLength={254}
                    required
                    aria-describedby={state.error ? 'register-error' : undefined}
                />
            </div>

            <div className={styles.field}>
                <label htmlFor="register-password">Password</label>
                <input
                    id="register-password"
                    name="password"
                    type="password"
                    autoComplete="new-password"
                    minLength={15}
                    maxLength={128}
                    required
                    aria-describedby={
                        state.error
                            ? 'register-password-help register-error'
                            : 'register-password-help'
                    }
                />
                <p id="register-password-help">
                    Use between 15 and 128 characters.
                </p>
            </div>

            {state.error && (
                <p className={styles.error} id="register-error" role="alert">
                    {state.error}
                </p>
            )}

            <Button type="submit" disabled={pending}>
                {pending ? 'Creating account...' : 'Create account'}
            </Button>
        </form>
    );
}