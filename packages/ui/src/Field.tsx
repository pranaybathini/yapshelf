import {
  forwardRef,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { cx } from './cx';

interface FieldChrome {
  /** Visible label. Required: placeholders are not labels. */
  label: ReactNode;
  /** Hide the label visually but keep it for screen readers. */
  hideLabel?: boolean;
  hint?: ReactNode;
  error?: ReactNode;
}

function useFieldIds(id: string | undefined) {
  const auto = useId();
  const fieldId = id ?? `ys-field-${auto}`;
  return { fieldId, hintId: `${fieldId}-hint`, errorId: `${fieldId}-error` };
}

function describedBy(ids: { hintId: string; errorId: string }, hint: unknown, error: unknown, extra?: string) {
  return [extra, hint ? ids.hintId : undefined, error ? ids.errorId : undefined].filter(Boolean).join(' ') || undefined;
}

function Chrome({
  fieldId,
  hintId,
  errorId,
  label,
  hideLabel,
  hint,
  error,
  className,
  children,
}: FieldChrome & { fieldId: string; hintId: string; errorId: string; className?: string; children: ReactNode }) {
  return (
    <div className={cx('ys-field', error ? 'has-error' : undefined, className)}>
      <label htmlFor={fieldId} className={cx('ys-field__label', hideLabel && 'ys-visually-hidden')}>
        {label}
      </label>
      {children}
      {hint ? (
        <p id={hintId} className="ys-field__hint">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="ys-field__error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size'>, FieldChrome {
  fieldClassName?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, hideLabel, hint, error, id, className, fieldClassName, ...rest },
  ref,
) {
  const ids = useFieldIds(id);
  return (
    <Chrome {...ids} label={label} hideLabel={hideLabel} hint={hint} error={error} className={fieldClassName}>
      <input
        ref={ref}
        id={ids.fieldId}
        className={cx('ys-input', className)}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(ids, hint, error, rest['aria-describedby'])}
        {...rest}
      />
    </Chrome>
  );
});

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement>, FieldChrome {
  fieldClassName?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { label, hideLabel, hint, error, id, className, fieldClassName, ...rest },
  ref,
) {
  const ids = useFieldIds(id);
  return (
    <Chrome {...ids} label={label} hideLabel={hideLabel} hint={hint} error={error} className={fieldClassName}>
      <textarea
        ref={ref}
        id={ids.fieldId}
        className={cx('ys-input', 'ys-textarea', className)}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(ids, hint, error, rest['aria-describedby'])}
        {...rest}
      />
    </Chrome>
  );
});

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'children'>, FieldChrome {
  options: readonly SelectOption[];
  icon?: ReactNode;
  fieldClassName?: string;
}

/** A styled native select: native keyboard and screen reader behaviour for free. */
export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { label, hideLabel, hint, error, id, className, fieldClassName, options, icon, ...rest },
  ref,
) {
  const ids = useFieldIds(id);
  return (
    <Chrome {...ids} label={label} hideLabel={hideLabel} hint={hint} error={error} className={fieldClassName}>
      <span className="ys-select">
        {icon && <span className="ys-select__icon" aria-hidden="true">{icon}</span>}
        <select
          ref={ref}
          id={ids.fieldId}
          className={cx('ys-input', 'ys-select__control', className)}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(ids, hint, error, rest['aria-describedby'])}
          {...rest}
        >
          {options.map((o) => (
            <option key={o.value} value={o.value} disabled={o.disabled}>
              {o.label}
            </option>
          ))}
        </select>
        {!rest.multiple && (rest.size ?? 1) <= 1 && (
          <svg className="ys-select__arrow" aria-hidden="true" width="16" height="16" viewBox="0 0 16 16">
            <path d="m4 6 4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </span>
    </Chrome>
  );
});

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: ReactNode;
  hint?: ReactNode;
}

export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox(
  { label, hint, id, className, ...rest },
  ref,
) {
  const auto = useId();
  const fieldId = id ?? `ys-check-${auto}`;
  return (
    <div className={cx('ys-checkbox', className)}>
      <input
        ref={ref}
        id={fieldId}
        type="checkbox"
        className="ys-checkbox__input"
        aria-describedby={hint ? `${fieldId}-hint` : undefined}
        {...rest}
      />
      <span className="ys-checkbox__text">
        <label htmlFor={fieldId} className="ys-checkbox__label">
          {label}
        </label>
        {hint ? (
          <span id={`${fieldId}-hint`} className="ys-field__hint">
            {hint}
          </span>
        ) : null}
      </span>
    </div>
  );
});
