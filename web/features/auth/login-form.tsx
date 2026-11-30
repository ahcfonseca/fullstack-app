'use client';

import { useActionState } from 'react';
import { Button } from '@/components/ui/button';
import { loginAction, type LoginState } from './login.action';
import styles from './login-form.module.css';

const initialState: LoginState = {};

export function LoginForm() {
    const [state, formAction, pending] = useActionState(
        loginAction,
        initialState,
    );

    return (
        <form className={styles.form} action={formAction}>
            <div className={styles.field}>
                <label htmlFor="login-email">Email</label>
                <input
                    id="login-email"
                    name="email"
                    type="email"
                    autoComplete="username"
                    required
                    aria-describedby={state.error ? 'login-error' : undefined}
                />
            </div>

            <div className={styles.field}>
                <label htmlFor="login-password">Password</label>
                <input
                    id="login-password"
                    name="password"
                    type="password"
                    autoComplete="current-password"
                    maxLength={128}
                    required
                    aria-describedby={state.error ? 'login-error' : undefined}
                />
            </div>

            {state.error && (
                <p className={styles.error} id="login-error" role="alert">
                    {state.error}
                </p>
            )}

            <Button type="submit" disabled={pending}>
                {pending ? 'Signing in...' : 'Sign in'}
            </Button>
        </form>
    );
}