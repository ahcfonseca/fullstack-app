'use client';

import type { ComponentPropsWithRef } from 'react';
import { Field, useField, type FieldProps } from './field';
import styles from './text-field.module.css';

type TextareaProps = ComponentPropsWithRef<'textarea'> & FieldProps;

export function Textarea({ id, label, description, error, className,
    'aria-describedby': externalDescription, 'aria-invalid': externalInvalid, ...props }: TextareaProps) {
    const field = useField(id, description, error, externalDescription);
    return <Field {...field} label={label} description={description} error={error}>
        <textarea rows={4} {...props} id={field.inputId}
            className={[styles.input, styles.textarea, className].filter(Boolean).join(' ')}
            aria-describedby={field.describedBy} aria-invalid={error ? true : externalInvalid} />
    </Field>;
}
