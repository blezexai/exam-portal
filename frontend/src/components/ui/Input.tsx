'use client';

import React, { useId } from 'react';
import styles from './Input.module.scss';

interface BaseFieldProps {
  label?: string;
  error?: string;
  helperText?: string;
  required?: boolean;
}

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement>,
    BaseFieldProps {}

export function Input({
  label,
  error,
  helperText,
  required,
  id,
  className = '',
  ...rest
}: InputProps) {
  const autoId = useId();
  const fieldId = id || autoId;
  const errorId = `${fieldId}-err`;

  return (
    <div className={`${styles.field} ${className}`}>
      {label && (
        <label htmlFor={fieldId} className={styles.label}>
          {label}
          {required && <span className={styles.req} aria-hidden="true">*</span>}
        </label>
      )}
      <input
        id={fieldId}
        required={required}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        className={`${styles.control} ${error ? styles.hasError : ''}`}
        {...rest}
      />
      {error && (
        <span id={errorId} className={styles.errorText} role="alert">
          {error}
        </span>
      )}
      {!error && helperText && <span className={styles.helper}>{helperText}</span>}
    </div>
  );
}

export interface SelectProps
  extends React.SelectHTMLAttributes<HTMLSelectElement>,
    BaseFieldProps {
  options: Array<{ value: string; label: string }>;
}

export function Select({
  label,
  error,
  helperText,
  required,
  options,
  id,
  className = '',
  ...rest
}: SelectProps) {
  const autoId = useId();
  const fieldId = id || autoId;
  const errorId = `${fieldId}-err`;

  return (
    <div className={`${styles.field} ${className}`}>
      {label && (
        <label htmlFor={fieldId} className={styles.label}>
          {label}
          {required && <span className={styles.req} aria-hidden="true">*</span>}
        </label>
      )}
      <select
        id={fieldId}
        required={required}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        className={`${styles.control} ${error ? styles.hasError : ''}`}
        {...rest}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      {error && (
        <span id={errorId} className={styles.errorText} role="alert">
          {error}
        </span>
      )}
      {!error && helperText && <span className={styles.helper}>{helperText}</span>}
    </div>
  );
}

export interface TextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement>,
    BaseFieldProps {}

export function Textarea({
  label,
  error,
  helperText,
  required,
  id,
  className = '',
  ...rest
}: TextareaProps) {
  const autoId = useId();
  const fieldId = id || autoId;
  const errorId = `${fieldId}-err`;

  return (
    <div className={`${styles.field} ${className}`}>
      {label && (
        <label htmlFor={fieldId} className={styles.label}>
          {label}
          {required && <span className={styles.req} aria-hidden="true">*</span>}
        </label>
      )}
      <textarea
        id={fieldId}
        required={required}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        className={`${styles.control} ${styles.textarea} ${error ? styles.hasError : ''}`}
        {...rest}
      />
      {error && (
        <span id={errorId} className={styles.errorText} role="alert">
          {error}
        </span>
      )}
      {!error && helperText && <span className={styles.helper}>{helperText}</span>}
    </div>
  );
}
