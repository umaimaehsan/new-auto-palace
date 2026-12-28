import Insights from '../components/ui/Charts';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { suppliersApi } from '../api/services';
import { parseError } from '../api/client';
import { useApi } from '../hooks/useApi';
import { useDebounce } from '../hooks/useDebounce';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import PageHeader from '../components/ui/PageHeader';
import ShowInsights from '../components/ui/ShowInsights';
import SidePanel from '../components/ui/SidePanel';
import { tr } from '../i18n/tr';
import StatCard from '../components/ui/StatCard';
import Pagination from '../components/ui/Pagination';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import { Avatar } from '../components/ui/Badges';
import { EmptyState, ErrorState, LoadingState } from '../components/ui/States';
import SupplierFormModal from '../components/suppliers/SupplierFormModal';
import SupplierPanel from '../components/suppliers/SupplierPanel';
import PaymentModal from '../components/suppliers/PaymentModal';
import { allPages, downloadCsv } from '../utils/csv';
import { formatPKR } from '../utils/format';

/**
 * Suppliers / Parties: cards with totals, search + filters, supplier table and a details side panel.
 * Money owed always comes from the ledger (the API sends it as `balance`).
 */
export default function Suppliers() {
  const { can } = useAuth();
  const toast = useToast();
  const [filters, setFilters] = useState({ q: '', status: '', hasBalance: '' });
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState(null);
  const [form, setForm] = useState({ open: false, supplier: null });
  const [payFor, setPayFor] = useState(null); // supplier to pay
  const [confirm, setConfirm] = useState(null); // supplier to (de)activate
  const [busy, setBusy] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const search = useDebounce(filters.q);

  const stats = useApi(() => suppliersApi.stats(), [refreshKey]);
  const params = { ...filters, q: search, page, limit: 8 };
  Object.keys(params).forEach((k) => params[k] === '' && delete params[k]);
  const list = useApi(() => suppliersApi.list(params), [JSON.stringify(params), refreshKey]);


  const setFilter = (key) => (e) => { setFilters((f) => ({ ...f, [key]: e.target.value })); setPage(1); };
  const refresh = () => setRefreshKey((k) => k + 1);

  const toggleActive = async () => {
    setBusy(true);
    try {
      if (confirm.isActive) await suppliersApi.deactivate(confirm.id);
      else await suppliersApi.activate(confirm.id);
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
      const all = await allPages(suppliersApi.list, { ...params, q: filters.q.trim() || undefined });
      if (!all.length) return toast.info(tr('No entries found'));
      downloadCsv(all.map(s => ({ name: s.name, contactPerson: s.contactPerson || '', phone: s.phone, city: s.city || '',
        address: s.address || '', owedToSupplier: s.balance, totalPurchased: s.totalPurchased, bills: s.billCount,
        notes: s.notes || '', active: s.isActive ? 'Yes' : 'No' })), 'suppliers.csv');
    } catch (err) {
      toast.error(parseError(err).message);
    }
  };

  const s = stats.data;
  return (
    <>
      <PageHeader
        title={tr('Suppliers / Parties')}
        badges={<span className="badge-info">{tr('Vendors & payables')}</span>}
        subtitle={tr('Keep your suppliers\' details, see how much you owe each one, and open their account statement.')}
        actions={<>
          {can('data.export') && <button className="btn-secondary" onClick={exportCsv}><span className="material-symbols-outlined">download</span>{tr('Export')}</button>}
          {can('supplier.manage') && <button className="btn-primary" onClick={() => setForm({ open: true, supplier: null })}><span className="material-symbols-outlined">add</span>{tr('Add Supplier')}</button>}
        </>}
      />
      <ShowInsights>
      <Insights show={['suppliers']} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={tr('Total suppliers')} icon="local_shipping" tone="primary" value={s?.total} loading={!s} helper={s ? tr('{v0} inactive', { v0: s.inactive }) : ' '} />
        <StatCard label={tr('Active suppliers')} icon="verified" tone="success" value={s?.active} loading={!s} helper={tr('You can buy from them')} />
        <StatCard label={tr('Total you owe')} icon="account_balance_wallet" tone="warning" value={s ? formatPKR(s.totalPayable) : undefined} loading={!s} helper={s ? tr('Across {v0} supplier{v1}', { v0: s.suppliersWithPayable, v1: s.suppliersWithPayable === 1 ? '' : 's' }) : ' '} />
        <StatCard label={tr('Unpaid purchase bills')} icon="pending_actions" tone="danger" value={s ? formatPKR(s.openBillsDue) : undefined} loading={!s} helper={s ? tr('{v0} bill{v1} not fully paid', { v0: s.openBills, v1: s.openBills === 1 ? '' : 's' }) : ' '} />
      </div>
      </ShowInsights>

      <div>
        <section className="card overflow-hidden">
          <div className="flex flex-wrap items-center gap-3 border-b border-line p-4">
            <div className="relative min-w-[200px] flex-1">
              <span className="material-symbols-outlined pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-faint">search</span>
              <input aria-label={tr('Search suppliers')} className="input !ps-10" placeholder={tr('Search name, contact, phone or city…')} value={filters.q} onChange={setFilter('q')} />
            </div>
            <select aria-label={tr('Active or inactive')} className="input !w-auto" value={filters.status} onChange={setFilter('status')}>
              <option value="">{tr('All suppliers')}</option><option value="active">{tr('Active only')}</option><option value="inactive">{tr('Inactive only')}</option>
            </select>
            <label className="flex items-center gap-2 text-body-md text-ink-2">
              <input type="checkbox" className="h-4 w-4 accent-primary-container" checked={filters.hasBalance === 'true'} onChange={(e) => { setFilters((f) => ({ ...f, hasBalance: e.target.checked ? 'true' : '' })); setPage(1); }} />
              {tr('I owe money')}
            </label>
            <button className="btn-ghost" onClick={() => { setFilters({ q: '', status: '', hasBalance: '' }); setPage(1); }}>{tr('Clear')}</button>
          </div>

          {list.loading && !list.data ? <LoadingState rows={6} /> : list.error && !list.data ? <ErrorState error={list.error} onRetry={list.reload} /> : list.data.items.length === 0 ? (
            <EmptyState icon="local_shipping" title={tr('No suppliers found')} hint={tr('Change the filters, or add your first supplier.')}
              action={can('supplier.manage') && <button className="btn-primary mt-2" onClick={() => setForm({ open: true, supplier: null })}>{tr('Add Supplier')}</button>} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px]">
                <thead><tr><th className="th">{tr('Supplier')}</th><th className="th">{tr('City')}</th><th className="th text-end">{tr('Bought so far')}</th><th className="th text-end">{tr('You owe')}</th><th className="th text-end">{tr('Actions')}</th></tr></thead>
                <tbody className="divide-y divide-line-soft">
                  {list.data.items.map((sup) => (
                    <tr key={sup.id} onClick={() => setSelectedId(sup.id)} className={`cursor-pointer ${sup.id === selectedId ? 'bg-info-bg' : 'hover:bg-subtle'}`}>
                      <td className="td">
                        <div className="flex items-center gap-3">
                          <Avatar name={sup.name} size={36} muted={!sup.isActive} />
                          <div className="min-w-0">
                            <button className="text-start text-label-lg text-ink hover:underline" onClick={() => setSelectedId(sup.id)}>{sup.name}</button>
                            <p className="text-body-sm text-muted">{sup.contactPerson ? `${sup.contactPerson} · ` : ''}{sup.phone}</p>
                            {!sup.isActive && <span className="badge-danger mt-1">{tr('Inactive')}</span>}
                          </div>
                        </div>
                      </td>
                      <td className="td text-body-md">{sup.city || '—'}</td>
                      <td className="td whitespace-nowrap text-end tnum"><p>{formatPKR(sup.totalPurchased)}</p><p className="text-body-sm text-muted">{tr('{v0} bill', { v0: sup.billCount })}{sup.billCount === 1 ? '' : 's'}</p></td>
                      <td className="td whitespace-nowrap text-end tnum">
                        {sup.balance > 0 ? <span className="text-label-lg text-danger">{formatPKR(sup.balance)}</span>
                          : sup.balance < 0 ? <span className="text-label-lg text-tertiary">{tr('Advance {v0}', { v0: formatPKR(-sup.balance) })}</span>
                          : <span className="text-muted">{tr('Nothing')}</span>}
                      </td>
                      <td className="td" onClick={(e) => e.stopPropagation()}>
                        <div className="flex justify-end gap-1">
                          {can('supplier_ledger.view') && <Link to={`/suppliers/${sup.id}/ledger`} className="btn-ghost !h-8 !px-2" title={tr('Statement')} aria-label={tr('Statement of {v0}', { v0: sup.name })}><span className="material-symbols-outlined">receipt_long</span></Link>}
                          {can('supplier.manage') && <button className="btn-ghost !h-8 !px-2" title={tr('Edit')} aria-label={tr('Edit {v0}', { v0: sup.name })} onClick={() => setForm({ open: true, supplier: sup })}><span className="material-symbols-outlined">edit</span></button>}
                          {can('supplier.manage') && <button className="btn-ghost !h-8 !px-2" title={sup.isActive ? tr('Deactivate') : tr('Activate')} aria-label={`${sup.isActive ? tr('Deactivate') : tr('Activate')} ${sup.name}`} onClick={() => setConfirm(sup)}><span className="material-symbols-outlined">{sup.isActive ? 'visibility_off' : 'undo'}</span></button>}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Pagination meta={list.data?.meta} onPage={setPage} label={tr('suppliers')} />
        </section>

      </div>

      {selectedId && (
        <SidePanel title={tr('Supplier details')} closeLabel={tr('Close details')} onClose={() => setSelectedId(null)}>
  <SupplierPanel supplierId={selectedId} refreshKey={refreshKey} onEdit={(sup) => setForm({ open: true, supplier: sup })} onPay={setPayFor} />
        </SidePanel>
      )}

      <SupplierFormModal open={form.open} supplier={form.supplier} onClose={() => setForm({ open: false, supplier: null })}
        onSaved={(saved) => { setForm({ open: false, supplier: null }); setSelectedId(saved.id); refresh(); }} />
      <PaymentModal open={!!payFor} supplier={payFor} onClose={() => setPayFor(null)} onSaved={() => { setPayFor(null); refresh(); }} />
      <ConfirmDialog open={!!confirm} busy={busy} danger={confirm?.isActive} title={confirm?.isActive ? tr('Deactivate supplier?') : tr('Activate supplier?')}
        message={confirm?.isActive ? tr('{v0} will not appear when you enter new purchases. Its history and balance are kept.', { v0: confirm?.name }) : tr('{v0} will be available for purchases again.', { v0: confirm?.name })}
        confirmLabel={confirm?.isActive ? tr('Deactivate') : tr('Activate')} onConfirm={toggleActive} onCancel={() => setConfirm(null)} />
    </>
  );
}
