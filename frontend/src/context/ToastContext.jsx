import { tr } from '../i18n/tr';
import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';

const ToastContext = createContext(null);
const STYLES = {
  success: { icon: 'check_circle', cls: 'border-ok-line bg-ok-bg text-ok-fg' },
  error: { icon: 'error', cls: 'border-bad-line bg-bad-bg text-bad-fg' },
  info: { icon: 'info', cls: 'border-info-line bg-info-bg text-info-fg' },
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const idRef = useRef(0);

  const dismiss = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const push = useCallback((type, message) => {
    const id = ++idRef.current;
    setToasts((t) => [...t, { id, type, message }]);
    setTimeout(() => dismiss(id), type === 'error' ? 7000 : 4000);
  }, [dismiss]);

  const api = useMemo(
    () => ({ success: (m) => push('success', m), error: (m) => push('error', m), info: (m) => push('info', m) }),
    [push],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="pointer-events-none fixed end-4 top-4 z-[100] flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2">
        {toasts.map((t) => (
          <div key={t.id} role={t.type === 'error' ? 'alert' : 'status'}
            className={`pointer-events-auto flex items-start gap-3 rounded-lg border p-3 shadow-hover ${STYLES[t.type].cls}`}>
            <span className="material-symbols-outlined icon-fill mt-0.5">{STYLES[t.type].icon}</span>
            <p className="flex-1 text-body-sm font-medium">{t.message}</p>
            <button onClick={() => dismiss(t.id)} aria-label={tr('Dismiss notification')} className="opacity-60 hover:opacity-100">
              <span className="material-symbols-outlined">close</span>
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>');
  return ctx;
}
