'use client';

import type { ComponentPropsWithRef } from 'react';
import { Field, useField, type FieldProps } from './field';
import styles from './text-field.module.css';
import selectStyles from './select.module.css';

type SelectProps = ComponentPropsWithRef<'select'> & FieldProps;

export function Select({ id, label, description, error, className, children,
    'aria-describedby': externalDescription, 'aria-invalid': externalInvalid, ...props }: SelectProps) {
    const field = useField(id, description, error, externalDescription);
    return <Field {...field} label={label} description={description} error={error}>
        <div className={selectStyles.control}>
            <select {...props} id={field.inputId}
                className={[styles.input, selectStyles.select, className].filter(Boolean).join(' ')}
                aria-describedby={field.describedBy} aria-invalid={error ? true : externalInvalid}>
                {children}
            </select>
            <svg className={selectStyles.indicator} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                <path d="m6 9 6 6 6-6" />
            </svg>
        </div>
    </Field>;
}
