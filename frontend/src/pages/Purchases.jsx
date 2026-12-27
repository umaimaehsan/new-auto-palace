import { tr } from '../i18n/tr';
import ShowInsights from '../components/ui/ShowInsights';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { purchasesApi, suppliersApi } from '../api/services';
import { useApi } from '../hooks/useApi';
import { useDebounce } from '../hooks/useDebounce';
import { useAuth } from '../context/AuthContext';
import PageHeader from '../components/ui/PageHeader';
import StatCard from '../components/ui/StatCard';
import Pagination from '../components/ui/Pagination';
import { EmptyState, ErrorState, LoadingState } from '../components/ui/States';
import { PaymentBadge, PurchaseStatusBadge } from '../components/purchases/StatusBadges';
import { formatPKR } from '../utils/format';

const EMPTY = { q: '', supplierId: '', status: '', payment: '', from: '', to: '' };
const shortDate = (d) => new Date(`${d}T00:00:00`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

/** Purchases list: stat cards, search + filters (supplier, status, dates) and a paged table. */
export default function Purchases() {
  const { can } = useAuth();
  const [filters, setFilters] = useState(EMPTY);
  const [page, setPage] = useState(1);
  const search = useDebounce(filters.q);

  const stats = useApi(() => purchasesApi.stats(), []);
  const suppliers = useApi(() => (can('supplier.view') ? suppliersApi.list({ limit: 100 }) : Promise.resolve(null)), []);
  const params = { ...filters, q: search, page, limit: 8 };
  Object.keys(params).forEach((k) => params[k] === '' && delete params[k]);
  const list = useApi(() => purchasesApi.list(params), [JSON.stringify(params)]);

  const setFilter = (key) => (e) => { setFilters((f) => ({ ...f, [key]: e.target.value })); setPage(1); };
  const s = stats.data;

  return (
    <>
      <PageHeader
        title={tr('Purchase Management')}
        badges={s && s.drafts > 0 && <span className="badge-warning">{tr('{v0} draft', { v0: s.drafts })}{s.drafts === 1 ? '' : 's'}{' '}{tr('waiting')}</span>}
        subtitle={tr('Record what you buy from suppliers. When a bill is posted your stock goes up and the supplier\'s balance is updated.')}
        actions={<>
          {can('supplier.view') && <Link to="/suppliers" className="btn-secondary"><span className="material-symbols-outlined">local_shipping</span>{tr('Suppliers')}</Link>}
          {can('purchase.create') && <Link to="/purchases/new" className="btn-primary"><span className="material-symbols-outlined">add</span>{tr('New Purchase Bill')}</Link>}
        </>}
      />

      <ShowInsights>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={tr('Today\'s purchases')} icon="local_shipping" tone="primary" value={s ? formatPKR(s.todayTotal) : undefined} loading={!s} helper={s ? tr('{v0} bill{v1} today', { v0: s.todayCount, v1: s.todayCount === 1 ? '' : 's' }) : ' '} />
        <StatCard label={tr('This month')} icon="calendar_month" tone="success" value={s ? formatPKR(s.monthTotal) : undefined} loading={!s} helper={s ? tr('{v0} bill{v1} this month', { v0: s.monthCount, v1: s.monthCount === 1 ? '' : 's' }) : ' '} />
        <StatCard label={tr('Total you owe suppliers')} icon="account_balance_wallet" tone="warning" value={s ? formatPKR(s.totalPayable) : undefined} loading={!s} helper={s ? tr('Across {v0} supplier{v1}', { v0: s.suppliersWithPayable, v1: s.suppliersWithPayable === 1 ? '' : 's' }) : ' '} />
        <StatCard label={tr('Unpaid bills')} icon="pending_actions" tone="danger" value={s ? formatPKR(s.openBillsDue) : undefined} loading={!s} helper={s ? tr('{v0} bill{v1} not fully paid', { v0: s.openBills, v1: s.openBills === 1 ? '' : 's' }) : ' '} />
      </div>
      </ShowInsights>

      <div className="card mt-6 overflow-hidden">
        <div className="flex flex-wrap items-end gap-3 border-b border-line p-4">
          <div className="relative min-w-[220px] flex-1">
            <span className="material-symbols-outlined pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-faint">search</span>
            <input aria-label={tr('Search purchases')} className="input !ps-10" placeholder={tr('Search bill number, supplier or supplier invoice…')} value={filters.q} onChange={setFilter('q')} />
          </div>
          {can('supplier.view') && (
            <select aria-label={tr('Supplier')} className="input !w-auto" value={filters.supplierId} onChange={setFilter('supplierId')}>
              <option value="">{tr('All suppliers')}</option>
              {suppliers.data?.items.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
          )}
          <select aria-label={tr('Bill status')} className="input !w-auto" value={filters.status} onChange={setFilter('status')}>
            <option value="">{tr('All statuses')}</option><option value="draft">{tr('Draft')}</option><option value="posted">{tr('Posted')}</option><option value="cancelled">{tr('Cancelled')}</option>
          </select>
          <select aria-label={tr('Payment status')} className="input !w-auto" value={filters.payment} onChange={setFilter('payment')}>
            <option value="">{tr('All payments')}</option><option value="unpaid">{tr('Unpaid')}</option><option value="partial">{tr('Partly paid')}</option><option value="paid">{tr('Paid')}</option>
          </select>
          <div><label htmlFor="p-from" className="sr-only">{tr('From date')}</label><input id="p-from" type="date" title={tr('From date')} className="input !w-auto" value={filters.from} onChange={setFilter('from')} /></div>
          <div><label htmlFor="p-to" className="sr-only">{tr('To date')}</label><input id="p-to" type="date" title={tr('To date')} className="input !w-auto" value={filters.to} onChange={setFilter('to')} /></div>
          <button className="btn-ghost" onClick={() => { setFilters(EMPTY); setPage(1); }}>{tr('Clear')}</button>
        </div>

        {list.loading && !list.data ? <LoadingState rows={6} /> : list.error && !list.data ? <ErrorState error={list.error} onRetry={list.reload} /> : list.data.items.length === 0 ? (
          <EmptyState icon="shopping_cart" title={tr('No purchases found')} hint={tr('Change the filters, or enter your first purchase bill.')}
            action={can('purchase.create') && <Link to="/purchases/new" className="btn-primary mt-2">{tr('New Purchase Bill')}</Link>} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px]">
              <thead><tr><th className="th">{tr('Bill no.')}</th><th className="th">{tr('Supplier')}</th><th className="th">{tr('Date')}</th><th className="th">{tr('Items')}</th><th className="th text-end">{tr('Total')}</th><th className="th text-end">{tr('Paid')}</th><th className="th text-end">{tr('Balance')}</th><th className="th">{tr('Status')}</th><th className="th text-end">{tr('Actions')}</th></tr></thead>
              <tbody className="divide-y divide-line-soft">
                {list.data.items.map((p) => (
                  <tr key={p.id} className="hover:bg-subtle">
                    <td className="td whitespace-nowrap"><Link to={`/purchases/${p.id}`} className="font-mono text-label-lg text-primary hover:underline">{p.purchaseNumber}</Link>{p.supplierInvoiceNo && <p className="text-body-sm text-muted">{tr('Ref: {v0}', { v0: p.supplierInvoiceNo })}</p>}</td>
                    <td className="td"><p className="text-label-lg">{p.supplier.name}</p><p className="text-body-sm text-muted">{p.supplier.city || ''}</p></td>
                    <td className="td whitespace-nowrap text-body-sm tnum">{shortDate(p.purchaseDate)}</td>
                    <td className="td max-w-[240px]"><p className="truncate text-body-md" title={p.itemsSummary}>{p.itemsSummary}</p><p className="text-body-sm text-muted">{tr('{v0} pcs in {v1} line', { v0: p.totalQuantity, v1: p.itemCount })}{p.itemCount === 1 ? '' : 's'}</p></td>
                    <td className="td whitespace-nowrap text-end text-label-lg tnum">{formatPKR(p.total)}</td>
                    <td className="td whitespace-nowrap text-end text-success tnum">{p.status === 'posted' ? formatPKR(p.paidAmount) : '—'}</td>
                    <td className={`td whitespace-nowrap text-end tnum ${p.balanceDue > 0 ? 'text-label-lg text-danger' : 'text-muted'}`}>{p.status === 'posted' ? formatPKR(p.balanceDue) : '—'}</td>
                    <td className="td"><div className="flex flex-col items-start gap-1"><PurchaseStatusBadge status={p.status} /><PaymentBadge status={p.paymentStatus} /></div></td>
                    <td className="td">
                      <div className="flex justify-end gap-1">
                        <Link to={`/purchases/${p.id}`} className="btn-ghost !h-8 !px-2" title={tr('View')} aria-label={tr('View {v0}', { v0: p.purchaseNumber })}><span className="material-symbols-outlined">visibility</span></Link>
                        {p.status === 'draft' && can('purchase.create') && <Link to={`/purchases/${p.id}/edit`} className="btn-ghost !h-8 !px-2" title={tr('Edit draft')} aria-label={tr('Edit {v0}', { v0: p.purchaseNumber })}><span className="material-symbols-outlined">edit</span></Link>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination meta={list.data?.meta} onPage={setPage} label={tr('purchase bills')} />
      </div>
    </>
  );
}
