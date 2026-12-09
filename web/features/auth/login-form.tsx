'use client';

import { useActionState } from 'react';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { Feedback } from '@/components/ui/feedback';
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
                <TextField label="Email"
                    id="login-email"
                    name="email"
                    type="email"
                    autoComplete="username"
                    required
                    aria-describedby={state.error ? 'login-error' : undefined}
                />

                <TextField label="Password"
                    id="login-password"
                    name="password"
                    type="password"
                    autoComplete="current-password"
                    maxLength={128}
                    required
                    aria-describedby={state.error ? 'login-error' : undefined}
                />

            {state.error && (
                <Feedback tone="error" id="login-error">
                    {state.error}
                </Feedback>
            )}

            <Button type="submit" disabled={pending}>
                {pending ? 'Signing in...' : 'Sign in'}
            </Button>
        </form>
    );
}
