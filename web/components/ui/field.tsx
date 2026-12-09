'use client';

import { useId, type ReactNode } from 'react';
import styles from './text-field.module.css';

export type FieldProps = {
    label: string;
    description?: string;
    error?: string;
};

export function useField(id?: string, description?: string, error?: string, externalDescription?: string) {
    const generatedId = useId();
    const inputId = id ?? generatedId;
    const descriptionId = `${inputId}-description`;
    const errorId = `${inputId}-error`;
    const describedBy = [externalDescription, description && descriptionId, error && errorId]
        .filter(Boolean).join(' ') || undefined;
    return { inputId, descriptionId, errorId, describedBy };
}

export function Field({ label, description, error, inputId, descriptionId, errorId, children }: FieldProps & {
    inputId: string;
    descriptionId: string;
    errorId: string;
    children: ReactNode;
}) {
    return <div className={styles.field}>
        <label className={styles.label} htmlFor={inputId}>{label}</label>
        {children}
        {description && <p className={styles.description} id={descriptionId}>{description}</p>}
        {error && <p className={styles.error} id={errorId}>{error}</p>}
    </div>;
}
