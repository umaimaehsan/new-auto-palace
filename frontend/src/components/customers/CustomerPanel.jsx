import { CreditFuel } from '../ui/FuelGauge';
import { tr } from '../../i18n/tr';
import { Link } from 'react-router-dom';
import { customersApi } from '../../api/services';
import { useApi } from '../../hooks/useApi';
import { useAuth } from '../../context/AuthContext';
import { Avatar } from '../ui/Badges';
import { ErrorState, LoadingState } from '../ui/States';
import { formatPKR } from '../../utils/format';
import { TYPE_BADGE, TYPE_LABEL, formatPhone } from '../../utils/customer';



const TYPE_TEXT = { OPENING: 'Opening balance', SALE: 'Sale', PAYMENT: 'Payment', ADJUSTMENT: 'Adjustment' };
const shortDate = (d) => new Date(`${d}T00:00:00`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

/** Side panel of the Customers screen: details, credit bar, quick actions and the last few ledger rows. */
export default function CustomerPanel({ customerId, refreshKey, onEdit, onPay }) {
  const { can } = useAuth();
  const canLedger = can('customer_ledger.view');
  const detail = useApi(() => customersApi.get(customerId), [customerId, refreshKey]);
  const recent = useApi(() => (canLedger ? customersApi.ledger(customerId, { limit: 5, order: 'desc' }) : Promise.resolve(null)), [customerId, refreshKey]);

  if (detail.loading && !detail.data) return <div className="card"><LoadingState rows={6} /></div>;
  if (detail.error && !detail.data) return <div className="card"><ErrorState error={detail.error} onRetry={detail.reload} title={tr('Could not load customer')} /></div>;
  const c = detail.data;


  return (
    <aside className="card overflow-hidden" aria-label={tr('Details of {v0}', { v0: c.name })}>
      <div className="p-5">
        <div className="flex items-start gap-3">
          <Avatar name={c.name} size={48} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-headline-sm">{c.name}</h2>
              {can('customer.manage') && !c.isWalkIn && <button className="rounded p-1 text-muted hover:bg-line-soft" onClick={() => onEdit(c)} aria-label={tr('Edit {v0}', { v0: c.name })}><span className="material-symbols-outlined text-[18px]">edit</span></button>}
            </div>
            <p className="text-body-sm font-semibold text-primary-container">{c.code}</p>
            <div className="mt-1 flex flex-wrap gap-1"><span className={TYPE_BADGE[c.customerType]}>{tr(TYPE_LABEL[c.customerType])}</span>{!c.isActive && <span className="badge-danger">{tr('Inactive')}</span>}{c.isWalkIn && <span className="badge-neutral">{tr('Built-in')}</span>}</div>
          </div>
        </div>
        <ul className="mt-4 space-y-1.5 text-body-sm text-ink-2">
          <li className="flex gap-2"><span className="material-symbols-outlined text-[18px] text-muted">call</span>{formatPhone(c.phone)}</li>
          <li className="flex gap-2"><span className="material-symbols-outlined text-[18px] text-muted">location_on</span>{[c.address, c.city].filter(Boolean).join(', ') || '—'}</li>
          {c.notes && <li className="flex gap-2"><span className="material-symbols-outlined text-[18px] text-muted">notes</span>{c.notes}</li>}
        </ul>
        {!c.isWalkIn && (
          <div className="mt-4 grid grid-cols-2 gap-2">
            {can('payment.receive') && <button className="btn-primary !h-10 !px-2 text-label-md" onClick={() => onPay(c)}><span className="material-symbols-outlined">payments</span>{tr('Record Payment')}</button>}
            {canLedger && <Link to={`/customers/${c.id}/ledger`} className="btn-secondary !h-10 !px-2 text-label-md"><span className="material-symbols-outlined">receipt_long</span>{tr('Full Ledger')}</Link>}
          </div>
        )}
      </div>

      {!c.isWalkIn && (
        <div className="border-t border-line bg-subtle p-5">
          <div className="rounded-xl border border-line bg-panel p-4">
            <p className="text-label-sm text-muted">{c.balance < 0 ? tr('ADVANCE PAID BY CUSTOMER') : tr('OUTSTANDING RECEIVABLE')}</p>
            <div className="mt-1 flex items-end justify-between gap-2">
              <p className={`text-headline-lg tnum ${c.balance > 0 ? 'text-danger' : 'text-ink'}`}>{formatPKR(Math.abs(c.balance))}</p>
              <p className="text-body-sm text-muted">{tr('Limit {v0}', { v0: formatPKR(c.creditLimit) })}</p>
            </div>
            <div className="mt-4 border-t border-line pt-4"><CreditFuel customer={c} /></div>
          </div>
          <div className="mt-3 rounded-lg border border-line bg-panel p-2 text-center"><p className="text-label-sm text-muted">{tr('Total received so far')}</p><p className="text-label-lg tnum">{formatPKR(c.totalPaid)}</p></div>
        </div>
      )}

      {!c.isWalkIn && (
        <div className="border-t border-line p-5">
          <h3 className="mb-3 text-label-lg">{tr('Recent activity')}</h3>
          {!canLedger ? <p className="text-body-sm text-muted">{tr('You do not have access to the ledger.')}</p>
            : recent.loading && !recent.data ? <LoadingState rows={3} />
            : recent.error ? <p className="text-body-sm text-danger">{recent.error.message}</p>
            : recent.data.items.length === 0 ? <p className="text-body-sm text-muted">{tr('No ledger entries yet.')}</p>
            : (
              <ul className="space-y-2">
                {recent.data.items.map((r) => (
                  <li key={r.id} className="flex items-start justify-between gap-3 rounded-lg bg-subtle p-3">
                    <div className="min-w-0"><p className="text-label-md">{tr(TYPE_TEXT[r.entryType] || r.entryType)}</p><p className="truncate text-body-sm text-muted" title={r.description}>{r.description}</p><p className="text-body-sm text-muted">{shortDate(r.entryDate)}</p></div>
                    <div className="shrink-0 text-end"><p className={`text-label-lg tnum ${r.debit > 0 ? 'text-danger' : 'text-success'}`}>{r.debit > 0 ? '+' : '−'}{formatPKR(r.debit > 0 ? r.debit : r.credit)}</p><p className="text-body-sm text-muted tnum">{tr('Bal {v0}', { v0: formatPKR(r.balanceAfter) })}</p></div>
                  </li>
                ))}
              </ul>
            )}
        </div>
      )}
    </aside>
  );
}
