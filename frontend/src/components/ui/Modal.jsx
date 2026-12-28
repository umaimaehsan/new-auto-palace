import { tr } from '../../i18n/tr';
import { useEffect, useRef } from 'react';

/** Level-3 surface from DESIGN.md: blurred navy backdrop + deep shadow. Esc / backdrop click closes. */
export default function Modal({ open, title, onClose, children, footer, size = 'md' }) {
  const ref = useRef(null);
  const latestClose = useRef(onClose);
  latestClose.current = onClose;
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && latestClose.current?.();
    document.addEventListener('keydown', onKey);
    const dialog = ref.current;
    if (!dialog.contains(document.activeElement)) {
      const field = dialog.querySelector('input:not([disabled]):not([type=hidden]):not([type=checkbox]),textarea:not([disabled])');
      (field || dialog).focus({ preventScroll: true });
    }
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);
  if (!open) return null;
  const width = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-3xl' }[size];
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(23,34,53,0.45)', backdropFilter: 'blur(4px)' }}
      onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title}
        className={`w-full ${width} rounded-lg bg-panel shadow-modal outline-none`}>
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <h2 className="text-headline-sm text-ink">{title}</h2>
          <button onClick={onClose} aria-label={tr('Close dialog')} className="rounded p-1 text-muted hover:bg-line-soft">
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>
        <div className="max-h-[70vh] overflow-y-auto px-6 py-5">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-line bg-subtle px-6 py-3 rounded-b-lg">{footer}</div>}
      </div>
    </div>
  );
}
