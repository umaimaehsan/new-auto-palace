import { tr } from '../i18n/tr';
import { useState } from 'react';
import { auditApi } from '../api/services';
import { useApi } from '../hooks/useApi';
import { useDebounce } from '../hooks/useDebounce';
import { formatDateTime } from '../utils/format';
import { OutcomeBadge } from './ui/Badges';
import Pagination from './ui/Pagination';
import { EmptyState, ErrorState, LoadingState } from './ui/States';

const ACTION_ICON = { CREATE: 'add_circle', UPDATE: 'edit', DELETE: 'delete', LOGIN: 'login', LOGOUT: 'logout', LOGIN_FAILED: 'gpp_bad', ACCESS_DENIED: 'block', PERMISSIONS_CHANGE: 'rule', PASSWORD_RESET: 'key', PASSWORD_CHANGE: 'key', DISABLE: 'person_off', ENABLE: 'person', POST: 'inventory', CANCEL: 'cancel', PAYMENT: 'payments', DEACTIVATE: 'visibility_off', ACTIVATE: 'visibility' };

/** Admin audit review (Requirements s.5). Read-only: there is no edit/delete in the UI or API. */
export default function AuditLogPanel({ userId, compact = false }) {
  const [filters, setFilters] = useState({ q: '', action: '', entityType: '', outcome: '', from: '', to: '' });
  const [page, setPage] = useState(1);
  const q = useDebounce(filters.q);
  const facets = useApi(() => auditApi.facets(), []);
  const params = { ...filters, q, userId, page, limit: compact ? 8 : 15 };
  Object.keys(params).forEach((k) => (params[k] === '' || params[k] === undefined) && delete params[k]);
  const { data, loading, error, reload } = useApi(() => auditApi.list(params), [JSON.stringify(params)]);

  const set = (k) => (e) => { setFilters((f) => ({ ...f, [k]: e.target.value })); setPage(1); };

  return (
    <div className="card overflow-hidden">
      <div className="flex flex-wrap gap-3 border-b border-line p-4">
        <div className="relative min-w-[200px] flex-1">
          <span className="material-symbols-outlined pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-faint">search</span>
          <input aria-label={tr('Search activity')} className="input !ps-10" placeholder={tr('Search by staff name or action…')} value={filters.q} onChange={set('q')} />
        </div>
        <select aria-label={tr('Filter by action')} className="input !w-auto" value={filters.action} onChange={set('action')}>
          <option value="">{tr('All actions')}</option>
          {facets.data?.actions.map((a) => <option key={a}>{a}</option>)}
        </select>
        {!compact && (
          <>
            <select aria-label={tr('Filter by record type')} className="input !w-auto" value={filters.entityType} onChange={set('entityType')}>
              <option value="">{tr('All records')}</option>
              {facets.data?.entityTypes.map((a) => <option key={a}>{a}</option>)}
            </select>
            <select aria-label={tr('Filter by outcome')} className="input !w-auto" value={filters.outcome} onChange={set('outcome')}>
              <option value="">{tr('Any outcome')}</option>
              <option value="success">{tr('Success')}</option><option value="failure">{tr('Failed')}</option><option value="denied">{tr('Denied')}</option>
            </select>
            <input aria-label={tr('From date')} type="date" className="input !w-auto" value={filters.from} onChange={set('from')} />
            <input aria-label={tr('To date')} type="date" className="input !w-auto" value={filters.to} onChange={set('to')} />
          </>
        )}
      </div>

      {loading && !data ? <LoadingState rows={6} /> : error && !data ? <ErrorState error={error} onRetry={reload} /> : data.items.length === 0 ? (
        <EmptyState icon="history" title={tr('No activity found')} hint={tr('Try clearing the filters.')} />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px]">
            <thead><tr><th className="th">{tr('When')}</th><th className="th">{tr('Who')}</th><th className="th">{tr('Action')}</th><th className="th">{tr('Record')}</th><th className="th">{tr('Outcome')}</th><th className="th">{tr('Counter')}</th></tr></thead>
            <tbody className="divide-y divide-line-soft">
              {data.items.map((r) => (
                <tr key={r.id} className="hover:bg-subtle">
                  <td className="td whitespace-nowrap text-body-sm tnum">{formatDateTime(r.createdAt)}</td>
                  <td className="td"><p className="text-label-lg">{r.username || '—'}</p><p className="text-body-sm text-muted">{r.roleName || 'anonymous'}</p></td>
                  <td className="td"><span className="inline-flex items-center gap-1.5 font-mono text-[12px] font-semibold text-ink-2"><span className="material-symbols-outlined text-[16px] text-muted">{ACTION_ICON[r.action] || 'bolt'}</span>{r.action}</span></td>
                  <td className="td"><p className="text-body-md">{r.entityLabel || '—'}</p><p className="text-body-sm text-muted">{r.entityType}{r.entityId ? ` · ${r.entityId.slice(0, 8)}` : ''}</p></td>
                  <td className="td"><OutcomeBadge outcome={r.outcome} /></td>
                  <td className="td text-body-sm text-muted"><p className="font-mono">{r.ipAddress || '—'}</p><p>{r.workstation || ''}</p></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pagination meta={data?.meta} onPage={setPage} label={tr('events')} />
    </div>
  );
}
