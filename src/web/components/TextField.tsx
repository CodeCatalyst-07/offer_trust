import { useId, type ComponentPropsWithRef, type ReactNode } from 'react';
import './TextField.css';

export interface TextFieldProps extends Omit<ComponentPropsWithRef<'input'>, 'children'> {
  /** Visible label. Always shown: placeholders are not labels. */
  label: string;
  /** Optional help text, linked with aria-describedby. */
  hint?: ReactNode;
  /** Error message. When set, the field is marked invalid and the message is linked. */
  error?: string | undefined;
}

/**
 * A labelled text input. Pass `id` when something else (an error summary link) must target it.
 * Pass `autoComplete` with a valid token such as "email" or "current-password".
 */
export function TextField({ label, hint, error, id, className, ...inputProps }: TextFieldProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const describedBy = [hint ? hintId : undefined, error ? errorId : undefined]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={['ot-field', error ? 'ot-field--error' : '', className].filter(Boolean).join(' ')}
    >
      <label className="ot-field__label" htmlFor={inputId}>
        {label}
      </label>
      {hint ? (
        <div id={hintId} className="ot-field__hint">
          {hint}
        </div>
      ) : null}
      {error ? (
        <p id={errorId} className="ot-field__error">
          <span className="visually-hidden">Error: </span>
          {error}
        </p>
      ) : null}
      <input
        {...inputProps}
        id={inputId}
        className="ot-field__input"
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
      />
    </div>
  );
}
