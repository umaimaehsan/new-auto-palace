import { tr } from '../../i18n/tr';
import { Gears, Mascot } from './Fun';

export function Spinner({ className = '' }) {
  return (
    <span role="status" aria-label={tr('Loading')}
      className={`inline-block h-5 w-5 animate-spin rounded-full border-2 border-primary-container border-t-transparent ${className}`} />
  );
}

export function LoadingState({ label = 'Loading…', rows = 0 }) {
  if (rows) {
    return (
      <div className="space-y-3 p-4" role="status" aria-label={label}>
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="h-10 animate-pulse rounded bg-line-soft" />
        ))}
      </div>
    );
  }
  return (
    <div className="flex items-center justify-center gap-3 p-10 text-muted" role="status">
      <Gears /> <span className="text-body-md">{label}</span>
    </div>
  );
}

export function ErrorState({ error, onRetry, title = tr('Could not load data') }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-2 p-10 text-center">
      <span className="material-symbols-outlined icon-fill text-[40px] text-danger">error</span>
      <h3 className="text-headline-sm text-ink">{title}</h3>
      <p className="max-w-md text-body-md text-muted">{error?.message || tr('Unexpected error.')}</p>
      {onRetry && (
        <button className="btn-secondary mt-2" onClick={onRetry}>
          <span className="material-symbols-outlined">refresh</span>{' '}{tr('Try again')}
        </button>
      )}
    </div>
  );
}

export function EmptyState({ icon = 'inbox', title, hint, action, art }) {
  return (
    <div className="flex flex-col items-center gap-2 p-10 text-center">
      {art || <Mascot />}
      <span className="material-symbols-outlined text-[24px] text-muted" aria-hidden="true">{icon}</span>
      <h3 className="text-headline-sm text-ink">{title}</h3>
      {hint && <p className="max-w-md text-body-md text-muted">{hint}</p>}
      {action}
    </div>
  );
}
