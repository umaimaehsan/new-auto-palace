import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { notificationsApi } from '../../api/services';
import { parseError } from '../../api/client';
import { useLanguage } from '../../context/LanguageContext';
import { useToast } from '../../context/ToastContext';
import { tr } from '../../i18n/tr';
import { currentSubscription, disablePush, enablePush, pushSupported, syncPushLanguage } from '../../utils/push';
import { timeAgo } from '../../utils/format';

const TEXT = {
  sale: ['receipt_long', 'Sale completed', '{invoice}: Rs. {total}'],
  low_stock: ['inventory_2', 'Low stock', '{name}: {qty} left'],
  out_of_stock: ['error', 'Out of stock', '{name}'],
  over_limit: ['credit_card_off', 'Customer over credit limit', '{name} owes Rs. {balance} (limit Rs. {limit})'],
  tasks_due: ['task_alt', 'Tasks due today', '{count} to-do item(s) are due today'],
  approval: ['fact_check', 'Discount approval requested', '{username} requested a discount review'],
};

export default function NotificationBell() {
  const { lang } = useLanguage();
  const toast = useToast();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [data, setData] = useState({ items: [], unread: 0 });
  const [publicKey, setPublicKey] = useState(null);
  const [enabled, setEnabled] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [busy, setBusy] = useState(false);
  const box = useRef(null);

  // A failure here must never disturb the page, so errors are swallowed.
  const load = useCallback(() => notificationsApi.list().then((d) => d?.items && setData(d)).catch(() => {}), []);

  useEffect(() => {
    load();
    const id = setInterval(load, 60_000);
    const onMessage = (e) => {
      if (e.data?.type === 'nap:notification') load();
      if (e.data?.type === 'nap:navigate') navigate(e.data.url);
    };
    navigator.serviceWorker?.addEventListener('message', onMessage);
    return () => { clearInterval(id); navigator.serviceWorker?.removeEventListener('message', onMessage); };
  }, [load, navigate]);

  useEffect(() => { syncPushLanguage(lang).catch(() => {}); }, [lang]);

  useEffect(() => {
    if (!open) return undefined;
    load();
    notificationsApi.config().then((c) => setPublicKey(c.publicKey)).catch(() => {});
    currentSubscription().then((s) => setEnabled(!!s && window.Notification?.permission === 'granted')).catch(() => {});
    setBlocked(window.Notification?.permission === 'denied');
    const outside = (e) => !box.current?.contains(e.target) && setOpen(false);
    const escape = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', outside);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('mousedown', outside); document.removeEventListener('keydown', escape); };
  }, [open, load]);

  const toggle = async () => {
    setBusy(true);
    try {
      if (enabled) { await disablePush(); setEnabled(false); }
      else {
        setEnabled(await enablePush(publicKey, lang));
        setBlocked(window.Notification.permission === 'denied');
      }
    } catch (err) {
      toast.error(err?.response ? parseError(err).message : tr('Could not turn on notifications in this browser.'));
    } finally {
      setBusy(false);
    }
  };

  const openItem = (n) => {
    setOpen(false);
    if (!n.readAt) notificationsApi.read(n.id).then(load).catch(() => {});
    navigate(n.url);
  };

  return (
    <div className="relative" ref={box}>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={`${tr('Notifications')}${data.unread ? ` (${data.unread})` : ''}`}
        className="relative flex h-9 w-9 items-center justify-center rounded text-muted hover:bg-line-soft">
        <span className="material-symbols-outlined">notifications</span>
        {data.unread > 0 && <span className="absolute -end-0.5 -top-0.5 min-w-[18px] rounded-full bg-danger px-1 text-[11px] font-bold text-white">{data.unread > 9 ? '9+' : data.unread}</span>}
      </button>

      {open && (
        <div className="fixed inset-x-2 top-16 z-30 overflow-hidden rounded-lg border border-line bg-panel shadow-hover sm:absolute sm:inset-x-auto sm:end-0 sm:top-12 sm:w-96">
          <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
            <h2 className="text-label-lg">{tr('Notifications')}</h2>
            {data.unread > 0 && <button type="button" className="text-label-md text-primary hover:underline" onClick={() => notificationsApi.readAll().then(load).catch(() => {})}>{tr('Mark all read')}</button>}
          </div>
          <ul className="max-h-80 divide-y divide-line overflow-y-auto">
            {data.items.length === 0 && <li className="px-4 py-6 text-center text-body-sm text-muted">{tr('No notifications yet.')}</li>}
            {data.items.map((n) => {
              const [icon, title, body] = TEXT[n.type] || ['info', n.type, ''];
              return (
                <li key={n.id}>
                  <button type="button" onClick={() => openItem(n)} className={`flex w-full gap-3 px-4 py-3 text-start hover:bg-line-soft ${n.readAt ? '' : 'bg-info-bg'}`}>
                    <span className="material-symbols-outlined text-muted">{icon}</span>
                    <span className="min-w-0 flex-1">
                      <span className={`block text-body-sm ${n.readAt ? '' : 'font-bold'}`}>{tr(title)}{!n.readAt && <span className="sr-only"> ({tr('unread')})</span>}</span>
                      <span className="block text-body-sm text-muted">{tr(body, n.params)}</span>
                      <span className="block text-label-sm text-faint">{timeAgo(n.createdAt)}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="border-t border-line px-4 py-3 text-body-sm">
            {!pushSupported() ? <p className="text-muted">{tr('This browser cannot show notifications. On iPhone, add the site to the Home Screen first. A secure (https) address is required.')}</p>
              : blocked ? <p className="text-muted">{tr('Notifications are blocked. Click the lock icon beside the address, set Notifications to Allow, then reload the page.')}</p>
                : publicKey === null ? <p className="text-muted">{tr('Notifications are not set up on the server yet.')}</p>
                  : <button type="button" className={`${enabled ? 'btn-secondary' : 'btn-primary'} w-full`} onClick={toggle} disabled={busy}>{tr(enabled ? 'Turn off notifications' : 'Enable notifications')}</button>}
          </div>
        </div>
      )}
    </div>
  );
}
