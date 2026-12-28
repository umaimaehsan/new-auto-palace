import QuantityInput from '../components/ui/QuantityInput';
import { tr } from '../i18n/tr';
import ShowInsights from '../components/ui/ShowInsights';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { productsApi, stockApi } from '../api/services';
import { parseError } from '../api/client';
import { useApi } from '../hooks/useApi';
import { useDebounce } from '../hooks/useDebounce';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import PageHeader from '../components/ui/PageHeader';
import StatCard from '../components/ui/StatCard';
import Pagination from '../components/ui/Pagination';
import FormField from '../components/ui/FormField';
import { EmptyState, ErrorState, LoadingState } from '../components/ui/States';
import { formatDateTime } from '../utils/format';

// Label + colour for each movement type
const TYPES = {
  OPENING: ['Opening stock', 'badge-info'], PURCHASE: ['Purchase received', 'badge-success'], SALE: ['POS out', 'badge-info'],
  CUSTOMER_RETURN: ['Sale return', 'badge-success'], SUPPLIER_RETURN: ['Purchase return', 'badge-warning'], DAMAGE: ['Damaged / scrap', 'badge-danger'],
  LOSS: ['Lost / shortage', 'badge-danger'], MANUAL_IN: ['Manual (+In)', 'badge-neutral'], MANUAL_OUT: ['Manual (-Out)', 'badge-neutral'],
};

// Ledger table. Also used by the product details page.
export function MovementTable({ state, onPage, compact }) {
  const { data, loading, error, reload } = state;
  if (loading && !data) return <div className="card"><LoadingState rows={5} /></div>;
  if (error && !data) return <div className="card"><ErrorState error={error} onRetry={reload} /></div>;
  if (!data || data.items.length === 0) return <div className="card"><EmptyState icon="swap_vert" title={tr('No movements yet')} hint={tr('Stock changes will appear here.')} /></div>;
  return (
    <div className="card overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px]">
          <thead><tr><th className="th">{tr('Date')}</th>{!compact && <th className="th">{tr('Part')}</th>}<th className="th">{tr('Type')}</th><th className="th text-end">{tr('In / Out')}</th><th className="th text-end">{tr('Balance')}</th><th className="th">{tr('Reason & user')}</th></tr></thead>
          <tbody className="divide-y divide-line-soft">
            {data.items.map((m) => {
              const [label, badge] = TYPES[m.movementType] || [m.movementType, 'badge-neutral'];
              return (
                <tr key={m.id} className="hover:bg-subtle">
                  <td className="td whitespace-nowrap text-body-sm tnum">{formatDateTime(m.createdAt)}</td>
                  {!compact && <td className="td"><Link to={`/inventory/${m.product.id}`} className="text-label-lg hover:underline">{m.product.name}</Link><p className="font-mono text-body-sm text-muted">{m.product.sku}</p></td>}
                  <td className="td"><span className={badge}>{tr(label)}</span></td>
                  <td className={`td text-end text-label-lg tnum ${m.quantityChange > 0 ? 'text-success' : 'text-danger'}`}>{m.quantityChange > 0 ? '+' : ''}{m.quantityChange}</td>
                  <td className="td text-end text-body-sm text-muted tnum">{m.quantityBefore} → <strong className="text-ink">{m.quantityAfter}</strong></td>
                  <td className="td text-body-sm"><p>{m.reason || '—'}</p><p className="text-muted">{m.username || 'system'}</p></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {onPage && <Pagination meta={data.meta} onPage={onPage} label={tr('movements')} />}
    </div>
  );
}

const GROUPS = [['', 'All'], ['manual', 'Manual adjustments'], ['damage', 'Damaged / lost']];

export default function StockMovements() {
  const { can } = useAuth();
  const [params] = useSearchParams();
  const [filters, setFilters] = useState({ q: '', group: '', from: '', to: '' });
  const [page, setPage] = useState(1);
  const search = useDebounce(filters.q);

  const query = { ...filters, q: search, page, limit: 10 };
  Object.keys(query).forEach((k) => query[k] === '' && delete query[k]);
  const ledger = useApi(() => stockApi.movements(query), [JSON.stringify(query)]);
  const summary = useApi(() => stockApi.summary(), []);
  const stats = useApi(() => productsApi.stats(), []);

  const set = (key, value) => { setFilters((f) => ({ ...f, [key]: value })); setPage(1); };
  const s = summary.data;

  return (
    <>
      <PageHeader title={tr('Stock Adjustments & Movements')}
        badges={<span className="badge-success">{tr('Stock is up to date')}</span>}
        subtitle={tr('See every time stock went up or down, and correct it when the shelf count is different.')}
        actions={<Link to="/inventory" className="btn-secondary"><span className="material-symbols-outlined rtl:rotate-180">arrow_back</span>{tr('Back to Inventory')}</Link>} />

      <ShowInsights>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={tr('Total stock items')} icon="inventory_2" tone="primary" value={stats.data?.total} loading={!stats.data} helper={tr('{v0} low • {v1} out', { v0: stats.data?.low ?? '–', v1: stats.data?.out ?? '–' })} />
        <StatCard label={tr('Adjustments today')} icon="edit_note" tone="warning" value={s?.adjustmentsToday} loading={!s} helper={tr('Manual, damage and loss')} />
        <StatCard label={tr('Damaged / lost (month)')} icon="delete_sweep" tone="danger" value={s?.damagedUnitsThisMonth} loading={!s} helper={tr('Units written off')} />
        <StatCard label={tr('Movements (24 hours)')} icon="swap_vert" tone="success" value={s?.movements24h} loading={!s} helper={tr('{v0} in • {v1} out', { v0: s?.in24h ?? '–', v1: s?.out24h ?? '–' })} />
      </div>
      </ShowInsights>

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-4">
          <div className="card flex flex-wrap items-center gap-3 p-4">
            <div className="relative min-w-[200px] flex-1">
              <span className="material-symbols-outlined pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-faint">search</span>
              <input aria-label={tr('Search movements')} className="input !ps-10" placeholder={tr('Search part, code or reason…')} value={filters.q} onChange={(e) => set('q', e.target.value)} />
            </div>
            <input aria-label={tr('From date')} type="date" className="input !w-auto" value={filters.from} onChange={(e) => set('from', e.target.value)} />
            <input aria-label={tr('To date')} type="date" className="input !w-auto" value={filters.to} onChange={(e) => set('to', e.target.value)} />
            <div className="flex w-full flex-wrap gap-2">
              {GROUPS.map(([value, label]) => (
                <button key={label} onClick={() => set('group', value)} aria-pressed={filters.group === value}
                  className={`rounded-full px-3 py-1 text-label-md ${filters.group === value ? 'bg-primary-container text-white' : 'bg-line-soft text-muted hover:text-ink'}`}>{tr(label)}</button>
              ))}
            </div>
          </div>
          <MovementTable state={ledger} onPage={setPage} />
        </div>

        {can('stock.adjust') ? <AdjustmentForm startProductId={params.get('productId')} onPosted={() => { ledger.reload(); summary.reload(); stats.reload(); }} /> : (
          <div className="card h-fit p-5 text-body-md text-muted"><span className="material-symbols-outlined mb-2 block text-warning">lock</span>{tr('Your role can view movements but cannot adjust stock.')}</div>
        )}
      </div>
    </>
  );
}

// "Record Adjustment" panel on the right
function AdjustmentForm({ startProductId, onPosted }) {
  const toast = useToast();
  const [product, setProduct] = useState(null);
  const [search, setSearch] = useState('');
  const [mode, setMode] = useState('increase');
  const [quantity, setQuantity] = useState('');
  const [reasonCode, setReasonCode] = useState('COUNT_CORRECTION');
  const [notes, setNotes] = useState('');
  const [certified, setCertified] = useState(false);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const debounced = useDebounce(search);

  // product picker: search while typing
  const results = useApi(() => (debounced.length >= 2 ? productsApi.list({ q: debounced, limit: 5 }) : Promise.resolve(null)), [debounced]);
  // when opened from a product page
  useEffect(() => {
    if (startProductId) productsApi.get(startProductId).then(setProduct).catch(() => {});
  }, [startProductId]);

  const current = product?.currentStock ?? 0;
  const qty = Number(quantity) || 0;
  const newLevel = mode === 'increase' ? current + qty : mode === 'decrease' ? current - qty : qty;

  const submit = async () => {
    const er = {};
    if (!product) er.product = tr('Select a product.');
    if (quantity === '' || !Number.isSafeInteger(qty) || qty < 0 || (mode !== 'set' && qty <= 0)) er.quantity = tr('Enter a quantity.');
    if (mode === 'decrease' && qty > current) er.quantity = tr('Only {v0} on hand.', { v0: current });
    if (!certified) er.certified = tr('Please confirm the physical check.');
    setErrors(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    try {
      await stockApi.adjust({ productId: product.id, mode, quantity: qty, reasonCode, notes: notes || undefined });
      toast.success(tr('Stock updated: {v0} is now {v1}.', { v0: product.name, v1: newLevel }));
      setProduct(await productsApi.get(product.id));
      setQuantity(''); setNotes(''); setCertified(false);
      onPosted();
    } catch (err) {
      toast.error(parseError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const MODES = [['increase', 'add_circle', 'Increase (+)'], ['decrease', 'do_not_disturb_on', 'Decrease (-)'], ['set', 'equal', 'Set exact (=)']];
  return (
    <aside className="card h-fit space-y-4 p-5">
      <div><h2 className="flex items-center gap-2 text-headline-sm"><span className="material-symbols-outlined text-primary-container">edit_note</span>{tr('Record Adjustment')}</h2>
        <p className="text-body-sm text-muted">{tr('Stock changes right away and the entry cannot be deleted. Your name is saved with it.')}</p></div>

      <FormField label={tr('Choose the part')} error={errors.product} required>
        {(p) => (
          <div className="relative">
            <input {...p} className="input" placeholder={tr('Type part name, code or number…')} value={product ? `${product.name} (${product.sku})` : search}
              onChange={(e) => { setProduct(null); setSearch(e.target.value); }} />
            {!product && results.data?.items.length > 0 && (
              <ul className="absolute inset-x-0 top-11 z-10 overflow-hidden rounded-lg border border-line bg-panel shadow-hover">
                {results.data.items.map((r) => <li key={r.id}><button type="button" className="w-full px-3 py-2 text-start text-body-md hover:bg-line-soft" onClick={() => { setProduct(r); setSearch(''); }}>{r.name} <span className="font-mono text-body-sm text-muted">{r.sku}</span></button></li>)}
              </ul>
            )}
          </div>
        )}
      </FormField>

      {product && (
        <div className="rounded-lg border border-line bg-subtle p-3 text-body-sm">
          <p>{tr('Current system count:')}{' '}<strong className="text-headline-sm tnum">{product.currentStock} {product.unit.abbreviation}</strong></p>
          {product.rackLocation && <p className="text-muted">{tr('Rack: {v0}', { v0: product.rackLocation })}</p>}
        </div>
      )}

      <div>
        <p className="label">{tr('Adjustment type')}</p>
        <div className="grid grid-cols-3 gap-2">
          {MODES.map(([value, icon, label]) => (
            <button key={value} type="button" aria-pressed={mode === value} onClick={() => setMode(value)}
              className={`flex flex-col items-center gap-1 rounded-lg border p-2 text-label-md ${mode === value ? 'border-primary-container bg-info-bg text-primary-container' : 'border-line text-muted'}`}>
              <span className="material-symbols-outlined">{icon}</span>{tr(label)}
            </button>
          ))}
        </div>
      </div>

      <FormField label={mode === 'set' ? tr('New quantity') : tr('Adjustment units')} error={errors.quantity} required>
        {(p) => <QuantityInput {...p} className={`input ${errors.quantity ? 'input-error' : ''}`} value={quantity} onChange={(e) => { setQuantity(e.target.value); setErrors((x) => ({ ...x, quantity: undefined })); }} />}
      </FormField>
      {product && quantity !== '' && <p className="text-body-sm text-muted">{tr('New stock level:')}{' '}<strong className={`tnum ${newLevel < 0 ? 'text-danger' : 'text-ink'}`}>{newLevel}</strong></p>}

      <FormField label={tr('Reason')} required>
        {(p) => (
          <select {...p} className="input" value={reasonCode} onChange={(e) => setReasonCode(e.target.value)}>
            <option value="COUNT_CORRECTION">{tr('Physical stock count correction')}</option><option value="DAMAGE">{tr('Damaged / scrapped')}</option>
            <option value="LOSS">{tr('Lost / shortage')}</option><option value="DATA_ENTRY_FIX">{tr('Data entry fix')}</option>
          </select>
        )}
      </FormField>
      <FormField label={tr('Notes (optional)')}>{(p) => <textarea {...p} rows={2} maxLength={300} className="input !h-auto py-2" value={notes} onChange={(e) => setNotes(e.target.value)} />}</FormField>

      <div>
        <label className="flex items-start gap-2 text-body-sm text-ink-2">
          <input type="checkbox" className="mt-0.5 h-4 w-4 accent-primary-container" checked={certified} onChange={(e) => { setCertified(e.target.checked); setErrors((x) => ({ ...x, certified: undefined })); }} />
          {tr('I checked the shelf and the number is correct. This entry will be saved permanently.')}
        </label>
        {errors.certified && <p role="alert" className="mt-1 text-body-sm text-danger">{errors.certified}</p>}
      </div>
      <button className="btn-primary w-full" onClick={submit} disabled={busy}><span className="material-symbols-outlined">verified</span>{busy ? tr('Posting…') : tr('Confirm & Post')}</button>
    </aside>
  );
}
