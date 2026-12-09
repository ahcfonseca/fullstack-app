'use client';

import { useId, useRef, type ReactNode } from 'react';
import { Button } from './button';
import styles from './dialog.module.css';

type DialogProps = {
    trigger: string;
    title: string;
    description?: string;
    children: ReactNode;
};

export function Dialog({ trigger, title, description, children }: DialogProps) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    const titleId = useId();
    const descriptionId = useId();
    return <>
        <Button variant="secondary" onClick={() => dialogRef.current?.showModal()} aria-haspopup="dialog">
            {trigger}
        </Button>
        <dialog ref={dialogRef} className={styles.dialog} aria-labelledby={titleId}
            aria-describedby={description ? descriptionId : undefined}
            onKeyDown={(event) => {
                if (event.key !== 'Tab') return;
                const focusable = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(
                    'button, [href], input, select, textarea, [tabindex], [contenteditable="true"]',
                )).filter((element) => element.tabIndex >= 0 && !element.matches(':disabled') && element.getClientRects().length > 0);
                const first = focusable[0];
                const last = focusable.at(-1);
                if (event.shiftKey && document.activeElement === first && last) {
                    event.preventDefault();
                    last.focus();
                } else if (!event.shiftKey && document.activeElement === last && first) {
                    event.preventDefault();
                    first.focus();
                }
            }}>
            <header className={styles.header}>
                <h2 id={titleId}>{title}</h2>
                <Button variant="secondary" onClick={() => dialogRef.current?.close()} aria-label={`Close ${title}`}>
                    Close
                </Button>
            </header>
            {description && <p id={descriptionId}>{description}</p>}
            <div className={styles.content}>{children}</div>
        </dialog>
    </>;
}
