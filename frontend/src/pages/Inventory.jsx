import { PriceFuel } from '../components/ui/FuelGauge';
import { tr } from '../i18n/tr';
import ShowInsights from '../components/ui/ShowInsights';
import Insights from '../components/ui/Charts';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { catalogApi, productsApi } from '../api/services';
import { parseError } from '../api/client';
import { useApi } from '../hooks/useApi';
import { useDebounce } from '../hooks/useDebounce';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import PageHeader from '../components/ui/PageHeader';
import StatCard from '../components/ui/StatCard';
import Pagination from '../components/ui/Pagination';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import { EmptyState, ErrorState, LoadingState } from '../components/ui/States';
import StockCell from '../components/inventory/StockCell';
import { downloadCsv } from '../utils/csv';
import { formatPKR } from '../utils/format';

const EMPTY_FILTERS = { q: '', categoryId: '', vehicleBrandId: '', quality: '', stock: '', status: 'active' };

export default function Inventory() {
  const { can } = useAuth();
  const toast = useToast();
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [confirm, setConfirm] = useState(null); // product to deactivate
  const [busy, setBusy] = useState(false);
  const search = useDebounce(filters.q);

  const lookups = useApi(() => catalogApi.all(), []);
  const stats = useApi(() => productsApi.stats(), []);

  // empty filter values are not sent to the API
  const params = { ...filters, q: search, page, limit: 10 };
  Object.keys(params).forEach((k) => params[k] === '' && delete params[k]);
  const list = useApi(() => productsApi.list(params), [JSON.stringify(params)]);

  const setFilter = (key) => (e) => { setFilters((f) => ({ ...f, [key]: e.target.value })); setPage(1); };
  const refresh = () => { list.reload(); stats.reload(); };

  const deactivate = async () => {
    setBusy(true);
    try {
      if (confirm.isActive) await productsApi.deactivate(confirm.id);
      else await productsApi.activate(confirm.id);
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
      downloadCsv(await productsApi.exportAll(), 'inventory.csv');
    } catch (err) {
      toast.error(parseError(err).message);
    }
  };

  const s = stats.data;
  return (
    <>
      <PageHeader
        title={tr('Stock & Products')}
        badges={s && <span className="badge-info">{tr('{v0} products', { v0: s.total })}</span>}
        subtitle={tr('See all your spare parts, how many you have on the shelf, which vehicles they fit and their prices.')}
        actions={
          <>
            {can('inventory.view') && <Link to="/inventory/stock" className="btn-secondary"><span className="material-symbols-outlined">swap_vert</span>{tr('Stock Movements')}</Link>}
            {can('import.run') && <Link to="/inventory/import" className="btn-secondary"><span className="material-symbols-outlined">upload_file</span>{tr('Import Products')}</Link>}
            {can('product.create') && <Link to="/inventory/new" className="btn-primary"><span className="material-symbols-outlined">add</span>{tr('Add New Product')}</Link>}
          </>
        }
      />
      <ShowInsights>
      <Insights show={['stock']} />

      {/* 4 cards. Low / Out cards also work as quick filters */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={tr('Total products')} icon="inventory_2" tone="primary" value={s?.total} loading={!s} helper={tr('Parts in your shop')} />
        <StatCard label={tr('In stock')} icon="check_circle" tone="success" value={s?.inStock} loading={!s} helper={tr('Quantity above zero')} />
        <StatCard label={tr('Running low')} icon="warning" tone="warning" value={s?.low} loading={!s} helper={tr('Time to order more')} />
        <StatCard label={tr('Out of stock')} icon="cancel" tone="danger" value={s?.out} loading={!s} helper={tr('None left on the shelf')} />
      </div>
      </ShowInsights>

      <div className="card mt-6 overflow-hidden">
        {/* Filters */}
        <div className="flex flex-wrap items-center gap-3 border-b border-line p-4">
          <div className="relative min-w-[220px] flex-1">
            <span className="material-symbols-outlined pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-faint">search</span>
            <input aria-label={tr('Search products')} className="input !ps-10" placeholder={tr('Search by part name, code, part number or barcode…')} value={filters.q} onChange={setFilter('q')} />
          </div>
          <select aria-label={tr('Category')} className="input !w-auto" value={filters.categoryId} onChange={setFilter('categoryId')}>
            <option value="">{tr('All Categories')}</option>
            {lookups.data?.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select aria-label={tr('Vehicle')} className="input !w-auto" value={filters.vehicleBrandId} onChange={setFilter('vehicleBrandId')}>
            <option value="">{tr('All vehicles')}</option>
            {lookups.data?.vehicleBrands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
          <select aria-label={tr('Stock status')} className="input !w-auto" value={filters.stock} onChange={setFilter('stock')}>
            <option value="">{tr('Stock: All')}</option><option value="in">{tr('In stock')}</option><option value="low">{tr('Low stock')}</option><option value="out">{tr('Out of stock')}</option>
          </select>
          <select aria-label={tr('Quality')} className="input !w-auto" value={filters.quality} onChange={setFilter('quality')}>
            <option value="">{tr('Quality: All')}</option><option>{tr('Genuine')}</option><option>{tr('OEM')}</option><option>{tr('Aftermarket')}</option>
          </select>
          <select aria-label={tr('Active or inactive')} className="input !w-auto" value={filters.status} onChange={setFilter('status')}>
            <option value="active">{tr('Active')}</option><option value="inactive">{tr('Inactive')}</option>
          </select>
          <button className="btn-ghost" onClick={() => { setFilters(EMPTY_FILTERS); setPage(1); }}>{tr('Clear')}</button>
          {can('data.export') && <button className="btn-secondary" onClick={exportCsv}><span className="material-symbols-outlined">download</span>{tr('Export')}</button>}
        </div>

        {/* Table */}
        {list.loading && !list.data ? <LoadingState rows={6} /> : list.error && !list.data ? <ErrorState error={list.error} onRetry={list.reload} /> : list.data.items.length === 0 ? (
          <EmptyState icon="inventory_2" title={tr('No products found')} hint={tr('Change the filters, or add your first product.')}
            action={can('product.create') && <Link to="/inventory/new" className="btn-primary mt-2">{tr('Add New Product')}</Link>} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px]">
              <thead>
                <tr>
                  <th className="th">{tr('Part name & number')}</th><th className="th">{tr('Fits vehicles')}</th><th className="th">{tr('Made in & quality')}</th>
                  <th className="th">{tr('In stock')}</th><th className="th text-end">{tr('Price')}</th><th className="th text-end">{tr('Actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft">
                {list.data.items.map((p) => (
                  <tr key={p.id} className={p.stockStatus === 'out' ? 'bg-bad-bg/50' : 'hover:bg-subtle'}>
                    <td className="td">
                      <Link to={`/inventory/${p.id}`} className="text-label-lg text-ink hover:underline">{p.name}</Link>
                      <p className="mt-0.5 font-mono text-[12px]">
                        <span className="text-primary">{p.partNumbers[0]?.partNumber || '—'}</span>
                        <span className="text-muted">{' '}{tr('• Code {v0}', { v0: p.sku })}</span>
                      </p>
                      <span className="badge-neutral mt-1">{p.category.name}</span>
                    </td>
                    <td className="td">
                      {p.compatibilities.length === 0 && <span className="text-body-sm text-muted">{tr('Not linked')}</span>}
                      <div className="flex max-w-[200px] flex-wrap gap-1">
                        {p.compatibilities.slice(0, 2).map((c) => <span key={c.id} className="rounded bg-line-soft px-2 py-0.5 text-body-sm">{c.vehicleModel.brand.name} {c.vehicleModel.name}</span>)}
                        {p.compatibilities.length > 2 && <span className="text-body-sm text-muted">+{p.compatibilities.length - 2}{' '}{tr('more')}</span>}
                      </div>
                    </td>
                    <td className="td"><p className="text-body-md">{p.origin?.countryName || '—'}</p><span className="badge-info mt-1">{p.quality}</span></td>
                    <td className="td"><StockCell product={p} /></td>
                    <td className="td text-end tnum">
                      <p className="text-label-lg">{formatPKR(p.salePrice)}</p>
                      {p.costPrice !== undefined && <p className="text-body-sm text-muted">{tr('Cost {v0}', { v0: formatPKR(p.costPrice) })}</p>}
                      {can('cost.view') && p.costPrice > 0 && <div className="mt-1">
                        <PriceFuel cost={p.costPrice} price={p.salePrice} compact />
                      </div>}
                    </td>
                    <td className="td">
                      <div className="flex justify-end gap-1">
                        <Link to={`/inventory/${p.id}`} className="btn-ghost !h-8 !px-2" title={tr('View')} aria-label={tr('View {v0}', { v0: p.name })}><span className="material-symbols-outlined">visibility</span></Link>
                        {can('product.edit') && <Link to={`/inventory/${p.id}/edit`} className="btn-ghost !h-8 !px-2" title={tr('Edit')} aria-label={tr('Edit {v0}', { v0: p.name })}><span className="material-symbols-outlined">edit</span></Link>}
                        {can('product.deactivate') && (
                          <button className="btn-ghost !h-8 !px-2" title={p.isActive ? tr('Deactivate') : tr('Activate')} aria-label={`${p.isActive ? tr('Deactivate') : tr('Activate')} ${p.name}`} onClick={() => setConfirm(p)}>
                            <span className="material-symbols-outlined">{p.isActive ? 'visibility_off' : 'undo'}</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination meta={list.data?.meta} onPage={setPage} label={tr('products')} />
      </div>

      {/* Owner-only value line (cost is hidden for everyone else) */}
      <p className="mt-4 flex items-center gap-2 rounded-lg border border-line bg-panel p-3 text-body-sm text-muted">
        <span className="material-symbols-outlined text-primary-container">shield</span>
        {s?.stockValueAtCost !== null && s?.stockValueAtCost !== undefined
          ? <>{tr('Stock value at cost:')}{' '}<strong className="text-ink">{formatPKR(s.stockValueAtCost)}</strong>{' '}{tr('• at retail:')}{' '}<strong className="text-ink">{formatPKR(s.stockValueAtRetail)}</strong></>
          : tr('Buying prices are private. Only people the owner allows can see them.')}
      </p>

      <ConfirmDialog open={!!confirm} busy={busy} danger={confirm?.isActive} title={confirm?.isActive ? tr('Deactivate product?') : tr('Activate product?')}
        message={confirm?.isActive ? tr('{v0} will be hidden from sale. Its stock history is kept.', { v0: confirm?.name }) : tr('{v0} will be available again.', { v0: confirm?.name })}
        confirmLabel={confirm?.isActive ? tr('Deactivate') : tr('Activate')} onConfirm={deactivate} onCancel={() => setConfirm(null)} />
    </>
  );
}
