import { tr } from '../../i18n/tr';
import { Link } from 'react-router-dom';
import { suppliersApi } from '../../api/services';
import { useApi } from '../../hooks/useApi';
import { useAuth } from '../../context/AuthContext';
import { Avatar } from '../ui/Badges';
import { ErrorState, LoadingState } from '../ui/States';
import { formatPKR } from '../../utils/format';

const TYPE_LABEL = { OPENING: 'Opening balance', PURCHASE: 'Purchase', PAYMENT: 'Payment', PURCHASE_RETURN: 'Return', ADJUSTMENT: 'Adjustment' };

const shortDate = (d) => new Date(`${d}T00:00:00`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

/** Side panel of the Suppliers screen: details, balance, quick actions and the last few ledger rows. */
export default function SupplierPanel({ supplierId, refreshKey, onEdit, onPay }) {
  const { can } = useAuth();
  const canLedger = can('supplier_ledger.view');
  const detail = useApi(() => suppliersApi.get(supplierId), [supplierId, refreshKey]);
  const recent = useApi(() => (canLedger ? suppliersApi.ledger(supplierId, { limit: 5, order: 'desc' }) : Promise.resolve(null)), [supplierId, refreshKey]);

  if (detail.loading && !detail.data) return <div className="card"><LoadingState rows={6} /></div>;
  if (detail.error && !detail.data) return <div className="card"><ErrorState error={detail.error} onRetry={detail.reload} title={tr('Could not load supplier')} /></div>;
  const s = detail.data;

  return (
    <aside className="card overflow-hidden" aria-label={tr('Details of {v0}', { v0: s.name })}>
      <div className="p-5">
        <div className="flex items-start gap-3">
          <Avatar name={s.name} size={48} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-headline-sm">{s.name}</h2>
              {can('supplier.manage') && <button className="rounded p-1 text-muted hover:bg-line-soft" onClick={() => onEdit(s)} aria-label={tr('Edit {v0}', { v0: s.name })}><span className="material-symbols-outlined text-[18px]">edit</span></button>}
            </div>
            <p className="text-body-sm text-muted">{s.contactPerson || tr('No contact person')}</p>
            {!s.isActive && <span className="badge-danger mt-1">{tr('Inactive')}</span>}
          </div>
        </div>
        <ul className="mt-4 space-y-1.5 text-body-sm text-ink-2">
          <li className="flex gap-2"><span className="material-symbols-outlined text-[18px] text-muted">call</span>{s.phone}</li>
          <li className="flex gap-2"><span className="material-symbols-outlined text-[18px] text-muted">location_on</span>{[s.address, s.city].filter(Boolean).join(', ') || '—'}</li>
          {s.notes && <li className="flex gap-2"><span className="material-symbols-outlined text-[18px] text-muted">notes</span>{s.notes}</li>}
        </ul>
        <div className="mt-4 grid grid-cols-3 gap-2">
          {can('supplier.manage') && <button className="btn-primary !h-10 !px-2 text-label-md" onClick={() => onPay(s)}><span className="material-symbols-outlined">payments</span>{tr('Pay')}</button>}
          {can('purchase.create') && s.isActive && <Link to={`/purchases/new?supplierId=${s.id}`} className="btn-secondary !h-10 !px-2 text-label-md"><span className="material-symbols-outlined">add_shopping_cart</span>{tr('Buy')}</Link>}
          {canLedger && <Link to={`/suppliers/${s.id}/ledger`} className="btn-secondary !h-10 !px-2 text-label-md"><span className="material-symbols-outlined">receipt_long</span>{tr('Ledger')}</Link>}
        </div>
      </div>

      <div className="border-t border-line bg-subtle p-5">
        <div className="rounded-xl border border-line bg-panel p-4">
          <p className="text-label-sm text-muted">{s.balance < 0 ? tr('ADVANCE PAID TO SUPPLIER') : tr('YOU OWE THIS SUPPLIER')}</p>
          <p className={`mt-1 text-headline-lg tnum ${s.balance > 0 ? 'text-danger' : s.balance < 0 ? 'text-tertiary' : 'text-ink'}`}>{formatPKR(Math.abs(s.balance))}</p>
          <p className="mt-1 text-body-sm text-muted">{tr('{v0} unpaid bill', { v0: s.openBills })}{s.openBills === 1 ? '' : 's'}{s.openBills > 0 && tr(' · {v0} due on bills', { v0: formatPKR(s.openBillsDue) })}</p>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 text-center">
          <div className="rounded-lg border border-line bg-panel p-2"><p className="text-label-sm text-muted">{tr('Bought')}</p><p className="text-label-lg tnum">{formatPKR(s.totalPurchased)}</p></div>
          <div className="rounded-lg border border-line bg-panel p-2"><p className="text-label-sm text-muted">{tr('Paid')}</p><p className="text-label-lg tnum">{formatPKR(s.totalPaid)}</p></div>
        </div>
      </div>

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
                  <div className="min-w-0">
                    <p className="text-label-md">{tr(TYPE_LABEL[r.entryType] || r.entryType)}</p>
                    <p className="truncate text-body-sm text-muted" title={r.description}>{r.description}</p>
                    <p className="text-body-sm text-muted">{shortDate(r.entryDate)}</p>
                  </div>
                  <p className={`shrink-0 text-label-lg tnum ${r.credit > 0 ? 'text-danger' : 'text-success'}`}>{r.credit > 0 ? '+' : '−'}{formatPKR(r.credit > 0 ? r.credit : r.debit)}</p>
                </li>
              ))}
            </ul>
          )}
      </div>
    </aside>
  );
}
