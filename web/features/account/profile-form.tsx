'use client';
import { useActionState } from 'react';
import { Button } from '@/components/ui/button';
import { updateProfileAction } from './profile.action';
import styles from './account.module.css';
export function ProfileForm({ email, displayName }: { email: string; displayName: string }) {
    const [state, action, pending] = useActionState(updateProfileAction, {});
    return <form action={action} className={styles.form}>
        <label>Display name<input name="displayName" defaultValue={displayName} maxLength={100} autoComplete="name" /></label>
        <label>Email<input name="email" type="email" defaultValue={email} required maxLength={254} autoComplete="email" /></label>
        {state.error && <p role="alert" className={styles.error}>{state.error}</p>}
        {state.success && <p role="status">{state.success}</p>}
        <Button type="submit" disabled={pending}>{pending ? 'Saving...' : 'Save profile'}</Button>
    </form>;
}
