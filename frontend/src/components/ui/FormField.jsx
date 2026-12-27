import { useId } from 'react';

/**
 * Accessible labelled field: <label htmlFor>, aria-invalid, aria-describedby for hint/error.
 * `children` may be a render-prop receiving the generated props for custom controls (select, etc.).
 */
export default function FormField({ label, error, hint, required, trailing, children, className = '' }) {
  const id = useId();
  const descId = `${id}-desc`;
  const props = { id, 'aria-invalid': !!error, 'aria-describedby': error || hint ? descId : undefined, 'aria-required': required || undefined };
  return (
    <div className={className}>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-label-md text-ink-2">
          {label}
          {required && <span className="ms-0.5 text-danger" aria-hidden="true">*</span>}
        </label>
        {trailing}
      </div>
      {typeof children === 'function' ? children(props) : children}
      {error ? (
        <p id={descId} role="alert" className="mt-1 text-body-sm text-danger">{error}</p>
      ) : hint ? (
        <p id={descId} className="mt-1 text-body-sm text-muted">{hint}</p>
      ) : null}
    </div>
  );
}
