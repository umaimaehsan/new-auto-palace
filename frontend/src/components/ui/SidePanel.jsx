import { useEffect, useRef } from 'react';

/** Details drawer. Closes with the button, Escape or a click outside. */
export default function SidePanel({ title, closeLabel, onClose, children }) {
  const ref = useRef(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const opener = document.activeElement;
    ref.current?.focus();
    // A dialog opened on top of the drawer handles Escape first.
    const onKey = (e) => e.key === 'Escape' && document.querySelectorAll('[role="dialog"]').length < 2 && close.current();
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); opener?.focus?.(); };
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-chrome/50" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title}
        className="flex h-full w-full max-w-md flex-col bg-panel shadow-modal outline-none">
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <h2 className="text-headline-sm text-ink">{title}</h2>
          <button type="button" onClick={onClose} aria-label={closeLabel} className="rounded p-1 text-muted hover:bg-line-soft">
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
      </aside>
    </div>
  );
}
