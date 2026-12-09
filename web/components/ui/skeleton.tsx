import type { ComponentPropsWithoutRef } from 'react';
import styles from './skeleton.module.css';

export function Skeleton({ className, ...props }: Omit<ComponentPropsWithoutRef<'span'>, 'children'>) {
    return <span {...props} aria-hidden="true" className={[styles.skeleton, className].filter(Boolean).join(' ')} />;
}

export function LoadingState({ label = 'Loading...' }: { label?: string }) {
    return <div role="status" aria-live="polite" className={styles.loading}>
        <p>{label}</p>
        <Skeleton /><Skeleton /><Skeleton />
    </div>;
}
