import type { ComponentPropsWithoutRef } from 'react';
import styles from './table.module.css';

type TableProps = ComponentPropsWithoutRef<'table'> & { caption: string };

export function Table({ caption, children, className, ...props }: TableProps) {
    return <div className={styles.scroll} role="region" aria-label={caption} tabIndex={0}>
        <table {...props} className={[styles.table, className].filter(Boolean).join(' ')}>
            <caption>{caption}</caption>
            {children}
        </table>
    </div>;
}
