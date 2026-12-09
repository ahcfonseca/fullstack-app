'use client';

import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { Feedback } from '@/components/ui/feedback';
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
                <TextField label="Email"
                    id="register-email"
                    name="email"
                    type="email"
                    autoComplete="username"
                    maxLength={254}
                    required
                    aria-describedby={state.error ? 'register-error' : undefined}
                />

                <TextField label="Password"
                    id="register-password"
                    name="password"
                    type="password"
                    autoComplete="new-password"
                    minLength={15}
                    maxLength={128}
                    required
                    description="Use between 15 and 128 characters."
                    aria-describedby={state.error ? 'register-error' : undefined}
                />

            {state.error && (
                <Feedback tone="error" id="register-error">
                    {state.error}
                </Feedback>
            )}

            <Button type="submit" disabled={pending}>
                {pending ? 'Creating account...' : 'Create account'}
            </Button>
        </form>
    );
}
