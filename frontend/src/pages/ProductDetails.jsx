import { PriceFuel } from '../components/ui/FuelGauge';
import { tr } from '../i18n/tr';
import { Link, useParams } from 'react-router-dom';
import { productsApi, stockApi } from '../api/services';
import { useApi } from '../hooks/useApi';
import { useAuth } from '../context/AuthContext';
import PageHeader from '../components/ui/PageHeader';
import { ErrorState, LoadingState } from '../components/ui/States';
import StockCell from '../components/inventory/StockCell';
import { MovementTable } from './StockMovements';
import { formatPKR } from '../utils/format';

// Details page of one product: info, fitment, barcodes, and its latest stock movements
export default function ProductDetails() {
  const { id } = useParams();
  const { can } = useAuth();
  const { data: p, loading, error, reload } = useApi(() => productsApi.get(id), [id]);
  const moves = useApi(() => (can('inventory.view') ? stockApi.movements({ productId: id, limit: 8 }) : Promise.resolve(null)), [id]);

  if (loading && !p) return <div className="card"><LoadingState rows={5} /></div>;
  if (error && !p) return <div className="card"><ErrorState error={error} onRetry={reload} title={tr('Could not load product')} /></div>;

  const info = [
    ['SKU', p.sku], ['Category', p.category.name], ['Brand', p.manufacturer?.name], ['Origin', p.origin?.countryName],
    ['Quality', p.quality], ['Unit', p.unit.name], ['Rack / bin', p.rackLocation],
  ];

  return (
    <>
      <Link to="/inventory" className="mb-3 inline-flex items-center gap-1 text-label-md text-primary-container hover:underline"><span className="material-symbols-outlined text-[18px] rtl:rotate-180">arrow_back</span>{tr('Back to Inventory')}</Link>
      <PageHeader title={p.name}
        badges={<>{!p.isActive && <span className="badge-danger !rounded">{tr('INACTIVE')}</span>}<span className="badge-info !rounded">{p.quality.toUpperCase()}</span></>}
        subtitle={p.description || undefined}
        actions={<>
          {can('stock.adjust') && <Link to={`/inventory/stock?productId=${p.id}`} className="btn-secondary"><span className="material-symbols-outlined">tune</span>{tr('Adjust Stock')}</Link>}
          {can('product.edit') && <Link to={`/inventory/${p.id}/edit`} className="btn-primary"><span className="material-symbols-outlined">edit</span>{tr('Edit')}</Link>}
        </>} />

      <div className="grid gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
        <div className="space-y-6">
          <div className="card p-5">
            <p className="mb-2 text-label-sm uppercase text-muted">{tr('Stock')}</p>
            <StockCell product={p} />
            <dl className="mt-4 divide-y divide-line-soft">
              <div className="flex justify-between py-2"><dt className="text-body-sm text-muted">{tr('Retail price')}</dt><dd className="tnum">{formatPKR(p.salePrice)}</dd></div>
              <div className="flex justify-between py-2"><dt className="text-body-sm text-muted">{tr('Wholesale price')}</dt><dd className="tnum">{p.wholesalePrice != null ? formatPKR(p.wholesalePrice) : '—'}</dd></div>
              {p.costPrice !== undefined && <div className="flex justify-between py-2"><dt className="text-body-sm text-muted">{tr('Purchase cost')}</dt><dd className="tnum">{formatPKR(p.costPrice)}</dd></div>}
            </dl>
            {can('cost.view') && p.costPrice > 0 && (
              <div className="fuel-block border-t border-line">
                <PriceFuel cost={p.costPrice} price={p.salePrice} />
                <PriceFuel cost={p.costPrice} price={p.wholesalePrice} title={tr('Wholesale markup')} />
              </div>
            )}
          </div>
          <div className="card p-5">
            <dl className="divide-y divide-line-soft">{info.map(([k, v]) => <div key={k} className="flex justify-between gap-4 py-2"><dt className="text-body-sm text-muted">{k}</dt><dd className="text-end">{v || '—'}</dd></div>)}</dl>
          </div>
        </div>

        <div className="space-y-6">
          <div className="card p-5">
            <h2 className="mb-3 text-headline-sm">{tr('Part numbers & barcodes')}</h2>
            <div className="flex flex-wrap gap-2">
              {p.partNumbers.map((x) => <span key={x.id} className="badge-info font-mono">{x.numberType}: {x.partNumber}</span>)}
              {p.barcodes.map((b) => <span key={b.id} className="badge-neutral font-mono"><span className="material-symbols-outlined text-[14px]">qr_code</span>{b.barcode}</span>)}
              {!p.partNumbers.length && !p.barcodes.length && <span className="text-body-sm text-muted">{tr('None added')}</span>}
            </div>
          </div>
          <div className="card p-5">
            <h2 className="mb-3 text-headline-sm">{tr('Compatible vehicles')}</h2>
            {p.compatibilities.length === 0 ? <p className="text-body-sm text-muted">{tr('No vehicle fitment added yet.')}</p> : (
              <ul className="divide-y divide-line-soft">
                {p.compatibilities.map((c) => (
                  <li key={c.id} className="flex justify-between py-2"><span className="text-label-lg">{c.vehicleModel.brand.name} {c.vehicleModel.name}</span>
                    <span className="text-body-sm text-muted">{c.yearFrom || c.yearTo ? `${c.yearFrom || '…'} – ${c.yearTo || '…'}` : tr('All years')}{c.engine ? ` • ${c.engine}` : ''}</span></li>
                ))}
              </ul>
            )}
          </div>
          {can('inventory.view') && (
            <div>
              <h2 className="mb-3 text-headline-sm">{tr('Latest stock movements')}</h2>
              <MovementTable state={moves} compact />
            </div>
          )}
        </div>
      </div>
    </>
  );
}
