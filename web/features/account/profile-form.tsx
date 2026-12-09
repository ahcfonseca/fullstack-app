'use client';
import { useActionState } from 'react';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { Feedback } from '@/components/ui/feedback';
import { updateProfileAction } from './profile.action';
import styles from './account.module.css';
export function ProfileForm({ email, displayName }: { email: string; displayName: string }) {
    const [state, action, pending] = useActionState(updateProfileAction, {});
    return <form action={action} className={styles.form}>
        <TextField label="Display name" name="displayName" defaultValue={displayName} maxLength={100} autoComplete="name" />
        <TextField label="Email" name="email" type="email" defaultValue={email} required maxLength={254} autoComplete="email" />
        {state.error && <Feedback tone="error">{state.error}</Feedback>}
        {state.success && <Feedback tone="success">{state.success}</Feedback>}
        <Button type="submit" disabled={pending}>{pending ? 'Saving...' : 'Save profile'}</Button>
    </form>;
}
