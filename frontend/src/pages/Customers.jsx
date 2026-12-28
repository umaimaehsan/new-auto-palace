import { CreditFuel } from '../components/ui/FuelGauge';
import Insights from '../components/ui/Charts';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { customersApi } from '../api/services';
import { parseError } from '../api/client';
import { useApi } from '../hooks/useApi';
import { useDebounce } from '../hooks/useDebounce';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import PageHeader from '../components/ui/PageHeader';
import { Binoculars } from '../components/ui/Scenes';
import ShowInsights from '../components/ui/ShowInsights';
import SidePanel from '../components/ui/SidePanel';
import { tr } from '../i18n/tr';
import StatCard from '../components/ui/StatCard';
import Pagination from '../components/ui/Pagination';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import { Avatar } from '../components/ui/Badges';
import { EmptyState, ErrorState, LoadingState } from '../components/ui/States';
import CustomerFormModal from '../components/customers/CustomerFormModal';
import CustomerPanel from '../components/customers/CustomerPanel';
import ReceivePaymentModal from '../components/customers/ReceivePaymentModal';
import { allPages, downloadCsv } from '../utils/csv';
import { formatPKR } from '../utils/format';
import { CUSTOMER_TYPES, TYPE_BADGE, TYPE_LABEL, formatPhone } from '../utils/customer';

const NO_FILTERS = { q: '', customerType: '', status: '', hasBalance: '', overLimit: '' };

/**
 * Customers: stat cards, search + filters, customer table and a details side panel.
 * What a customer owes always comes from the ledger (the API sends it as `balance`).
 */
export default function Customers() {
  const { can } = useAuth();
  const toast = useToast();
  const [filters, setFilters] = useState(NO_FILTERS);
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState(null);
  const [form, setForm] = useState({ open: false, customer: null });
  const [payFor, setPayFor] = useState(null); // customer who is paying
  const [confirm, setConfirm] = useState(null); // customer to (de)activate
  const [busy, setBusy] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const search = useDebounce(filters.q);

  const stats = useApi(() => customersApi.stats(), [refreshKey]);
  const params = { ...filters, q: search, page, limit: 8 };
  Object.keys(params).forEach((k) => params[k] === '' && delete params[k]);
  const list = useApi(() => customersApi.list(params), [JSON.stringify(params), refreshKey]);


  const setFilter = (key) => (e) => { setFilters((f) => ({ ...f, [key]: e.target.value })); setPage(1); };
  const setCheck = (key) => (e) => { setFilters((f) => ({ ...f, [key]: e.target.checked ? 'true' : '' })); setPage(1); };
  const refresh = () => setRefreshKey((k) => k + 1);

  const toggleActive = async () => {
    setBusy(true);
    try {
      if (confirm.isActive) await customersApi.deactivate(confirm.id);
      else await customersApi.activate(confirm.id);
      toast.success(confirm.isActive ? tr('{v0} deactivated.', { v0: confirm.name }) : tr('{v0} activated.', { v0: confirm.name }));
      refresh();
    } catch (err) {
      toast.error(parseError(err).message);
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  };

  const exportCsv = async () => {
    try {
      const all = await allPages(customersApi.list, { ...params, q: filters.q.trim() || undefined });
      if (!all.length) return toast.info(tr('No entries found'));
      downloadCsv(all.map((c) => ({ code: c.code, name: c.name, phone: c.phone || '', type: c.customerType, city: c.city || '', creditLimit: c.creditLimit, owes: c.balance, active: c.isActive ? 'Yes' : 'No' })), 'customers.csv');
    } catch (err) {
      toast.error(parseError(err).message);
    }
  };

  const s = stats.data;
  return (
    <>
      <PageHeader
        title={tr('Customers')}
        badges={<span className="badge-info">{tr('Directory & accounts')}</span>}
        subtitle={tr('Customer profiles, credit limits and udhaar (khata). See who owes you and receive payments.')}
        actions={<>
          {can('data.export') && <button className="btn-secondary" onClick={exportCsv}><span className="material-symbols-outlined">download</span>{tr('Export')}</button>}
          {can('customer.manage') && <button className="btn-primary" onClick={() => setForm({ open: true, customer: null })}><span className="material-symbols-outlined">person_add</span>{tr('Add Customer')}</button>}
        </>}
      />
      <ShowInsights>
      <Insights show={['customers']} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={tr('Total customers')} icon="groups" tone="primary" value={s?.total} loading={!s} helper={s ? tr('{v0} inactive', { v0: s.inactive }) : ' '} />
        <StatCard label={tr('Active accounts')} icon="verified" tone="success" value={s?.active} loading={!s} helper={tr('Can buy from you')} />
        <StatCard label={tr('Customers who owe')} icon="warning" tone="warning" value={s?.customersWithBalance} loading={!s} helper={s ? tr('{v0} over credit limit', { v0: s.overLimitCount }) : ' '} />
        <StatCard label={tr('Total receivable')} icon="account_balance_wallet" tone="danger" value={s ? formatPKR(s.totalReceivable) : undefined} loading={!s} helper={tr('Money customers owe you')} />
      </div>
      </ShowInsights>

      <div>
        <section className="card overflow-hidden">
          <div className="flex flex-wrap items-center gap-3 border-b border-line p-4">
            <div className="relative min-w-[200px] flex-1">
              <span className="material-symbols-outlined pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-faint">search</span>
              <input aria-label={tr('Search customers')} className="input !ps-10" placeholder={tr('Search name, phone, code or city…')} value={filters.q} onChange={setFilter('q')} />
            </div>
            <select aria-label={tr('Customer type')} className="input !w-auto" value={filters.customerType} onChange={setFilter('customerType')}>
              <option value="">{tr('All types')}</option>{CUSTOMER_TYPES.map(([v, l]) => <option key={v} value={v}>{tr(l)}</option>)}
            </select>
            <select aria-label={tr('Active or inactive')} className="input !w-auto" value={filters.status} onChange={setFilter('status')}>
              <option value="">{tr('All statuses')}</option><option value="active">{tr('Active only')}</option><option value="inactive">{tr('Inactive only')}</option>
            </select>
            <label className="flex items-center gap-2 text-body-md text-ink-2"><input type="checkbox" className="h-4 w-4 accent-primary-container" checked={filters.hasBalance === 'true'} onChange={setCheck('hasBalance')} />{tr('Owes money')}</label>
            <label className="flex items-center gap-2 text-body-md text-ink-2"><input type="checkbox" className="h-4 w-4 accent-primary-container" checked={filters.overLimit === 'true'} onChange={setCheck('overLimit')} />{tr('Over limit')}</label>
            <button className="btn-ghost" onClick={() => { setFilters(NO_FILTERS); setPage(1); }}>{tr('Clear')}</button>
          </div>

          {list.loading && !list.data ? <LoadingState rows={6} /> : list.error && !list.data ? <ErrorState error={list.error} onRetry={list.reload} /> : list.data.items.length === 0 ? (
            <EmptyState art={search ? <Binoculars /> : undefined} icon="groups" title={tr('No customers found')} hint={tr('Change the filters, or add your first customer.')}
              action={can('customer.manage') && <button className="btn-primary mt-2" onClick={() => setForm({ open: true, customer: null })}>{tr('Add Customer')}</button>} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead><tr><th className="th">{tr('Customer')}</th><th className="th text-end">{tr('Owes you & credit')}</th><th className="th text-end">{tr('Actions')}</th></tr></thead>
                <tbody className="divide-y divide-line-soft">
                  {list.data.items.map((c) => {
                    return (
                      <tr key={c.id} onClick={() => setSelectedId(c.id)} className={`cursor-pointer ${c.id === selectedId ? 'bg-info-bg' : c.overLimit ? 'bg-bad-bg/50' : 'hover:bg-subtle'}`}>
                        <td className="td">
                          <div className="flex items-center gap-3">
                            <Avatar name={c.name} size={36} muted={!c.isActive} />
                            <div className="min-w-0">
                              <button className="text-start text-label-lg text-ink hover:underline" onClick={() => setSelectedId(c.id)}>{c.name}</button>
                              <p className="text-body-sm text-muted"><span className="font-semibold text-primary-container">{c.code}</span> · {formatPhone(c.phone)}</p>
                              <div className="mt-1 flex flex-wrap gap-1"><span className={TYPE_BADGE[c.customerType]}>{tr(TYPE_LABEL[c.customerType])}</span>{c.isWalkIn && <span className="badge-neutral">{tr('Built-in')}</span>}{!c.isActive && <span className="badge-danger">{tr('Inactive')}</span>}</div>
                            </div>
                          </div>
                        </td>
                        <td className="td text-end tnum">
                          {c.balance > 0 ? <p className="text-label-lg text-danger">{formatPKR(c.balance)}</p> : c.balance < 0 ? <p className="text-label-lg text-success">{tr('Advance {v0}', { v0: formatPKR(-c.balance) })}</p> : <p className="text-muted">{tr('Nothing')}</p>}
                          <p className="text-body-sm text-muted">{c.creditLimit > 0 ? tr('Limit {v0}', { v0: formatPKR(c.creditLimit) }) : tr('No credit')}</p>
                          {!c.isWalkIn && (c.creditLimit > 0 || c.balance > 0) && (
                            <div className="mt-1"><CreditFuel customer={c} compact /></div>
                          )}
                        </td>
                        <td className="td" onClick={(e) => e.stopPropagation()}>
                          <div className="flex justify-end gap-1">
                            {can('customer_ledger.view') && !c.isWalkIn && <Link to={`/customers/${c.id}/ledger`} className="btn-ghost !h-8 !px-2" title={tr('Ledger')} aria-label={tr('Ledger of {v0}', { v0: c.name })}><span className="material-symbols-outlined">receipt_long</span></Link>}
                            {can('payment.receive') && !c.isWalkIn && c.balance > 0 && <button className="btn-ghost !h-8 !px-2" title={tr('Receive payment')} aria-label={tr('Receive payment from {v0}', { v0: c.name })} onClick={() => setPayFor(c)}><span className="material-symbols-outlined">payments</span></button>}
                            {can('customer.manage') && !c.isWalkIn && <button className="btn-ghost !h-8 !px-2" title={tr('Edit')} aria-label={tr('Edit {v0}', { v0: c.name })} onClick={() => setForm({ open: true, customer: c })}><span className="material-symbols-outlined">edit</span></button>}
                            {can('customer.manage') && !c.isWalkIn && <button className="btn-ghost !h-8 !px-2" title={c.isActive ? tr('Deactivate') : tr('Activate')} aria-label={`${c.isActive ? tr('Deactivate') : tr('Activate')} ${c.name}`} onClick={() => setConfirm(c)}><span className="material-symbols-outlined">{c.isActive ? 'visibility_off' : 'undo'}</span></button>}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <Pagination meta={list.data?.meta} onPage={setPage} label={tr('customers')} />
        </section>

      </div>

      {selectedId && (
        <SidePanel title={tr('Customer details')} closeLabel={tr('Close details')} onClose={() => setSelectedId(null)}>
  <CustomerPanel customerId={selectedId} refreshKey={refreshKey} onEdit={(c) => setForm({ open: true, customer: c })} onPay={setPayFor} />
        </SidePanel>
      )}

      <CustomerFormModal open={form.open} customer={form.customer} onClose={() => setForm({ open: false, customer: null })}
        onSaved={(saved) => { setForm({ open: false, customer: null }); setSelectedId(saved.id); refresh(); }} />
      <ReceivePaymentModal open={!!payFor} customer={payFor} onClose={() => setPayFor(null)} onSaved={() => { setPayFor(null); refresh(); }} />
      <ConfirmDialog open={!!confirm} busy={busy} danger={confirm?.isActive} title={confirm?.isActive ? tr('Deactivate customer?') : tr('Activate customer?')}
        message={confirm?.isActive ? tr('{v0} will not appear when you make a sale. The history and balance are kept.', { v0: confirm?.name }) : tr('{v0} will be able to buy again.', { v0: confirm?.name })}
        confirmLabel={confirm?.isActive ? tr('Deactivate') : tr('Activate')} onConfirm={toggleActive} onCancel={() => setConfirm(null)} />
    </>
  );
}
