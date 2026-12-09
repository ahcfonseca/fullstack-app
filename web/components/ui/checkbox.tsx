'use client';

import type { ComponentPropsWithRef } from 'react';
import { useField, type FieldProps } from './field';
import styles from './text-field.module.css';

type CheckboxProps = Omit<ComponentPropsWithRef<'input'>, 'type' | 'children'> & FieldProps;

export function Checkbox({ id, label, description, error, className,
    'aria-describedby': externalDescription, 'aria-invalid': externalInvalid, ...props }: CheckboxProps) {
    const field = useField(id, description, error, externalDescription);
    return <div className={styles.field}>
        <label className={styles.checkboxLabel} htmlFor={field.inputId}>
            <input {...props} type="checkbox" id={field.inputId}
                className={[styles.checkbox, className].filter(Boolean).join(' ')}
                aria-describedby={field.describedBy} aria-invalid={error ? true : externalInvalid} />
            <span>{label}</span>
        </label>
        {description && <p className={styles.description} id={field.descriptionId}>{description}</p>}
        {error && <p className={styles.error} id={field.errorId}>{error}</p>}
    </div>;
}
