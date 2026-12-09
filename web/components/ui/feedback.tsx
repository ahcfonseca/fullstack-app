import type { ComponentPropsWithoutRef } from 'react';
import styles from './feedback.module.css';

type FeedbackProps = ComponentPropsWithoutRef<'div'> & {
    tone?: 'info' | 'success' | 'error';
};

export function Feedback({ tone = 'info', role, className, ...props }: FeedbackProps) {
    return <div {...props} role={role ?? (tone === 'error' ? 'alert' : 'status')}
        className={[styles.feedback, styles[tone], className].filter(Boolean).join(' ')} />;
}
