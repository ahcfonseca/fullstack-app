'use client';

import type { ComponentPropsWithRef } from 'react';
import { Field, useField, type FieldProps } from './field';
import styles from './text-field.module.css';

type TextFieldProps = Omit<ComponentPropsWithRef<'input'>, 'children' | 'type'> & FieldProps & {
    type?: 'text' | 'email' | 'password' | 'search' | 'tel' | 'url' | 'number' | 'date' | 'datetime-local' | 'time' | 'month' | 'week';
};

export function TextField({
    id,
    label,
    description,
    error,
    'aria-describedby': externalDescription,
    'aria-invalid': externalInvalid,
    className,
    ...props
}: TextFieldProps) {
    const field = useField(id, description, error, externalDescription);

    return (
        <Field {...field} label={label} description={description} error={error}>
            <input
                {...props}
                className={[styles.input, className].filter(Boolean).join(' ')}
                id={field.inputId}
                aria-describedby={field.describedBy}
                aria-invalid={error ? true : externalInvalid}
            />
        </Field>
    );
}
