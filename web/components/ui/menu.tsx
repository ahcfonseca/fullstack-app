'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import styles from './menu.module.css';

// This navigation disclosure uses ordinary links and native Tab navigation.
export function Menu({ label, children }: { label: string; children: ReactNode }) {
    const detailsRef = useRef<HTMLDetailsElement>(null);
    const summaryRef = useRef<HTMLElement>(null);

    useEffect(() => {
        function closeOutside(event: PointerEvent) {
            const details = detailsRef.current;
            if (details?.open && event.target instanceof Node && !details.contains(event.target)) {
                details.open = false;
            }
        }
        document.addEventListener('pointerdown', closeOutside);
        return () => document.removeEventListener('pointerdown', closeOutside);
    }, []);

    return <details className={styles.menu} ref={detailsRef}
        onKeyDown={(event) => {
            if (event.key === 'Escape' && detailsRef.current?.open) {
                event.preventDefault();
                detailsRef.current.open = false;
                summaryRef.current?.focus();
            }
        }}
        onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget) && detailsRef.current) {
                detailsRef.current.open = false;
            }
        }}>
        <summary ref={summaryRef} className={styles.trigger}>{label}</summary>
        <nav className={styles.panel} aria-label={label}
            onClick={(event) => {
                if (event.target instanceof Element && event.target.closest('a') && detailsRef.current) {
                    detailsRef.current.open = false;
                }
            }}>
            {children}
        </nav>
    </details>;
}
