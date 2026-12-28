import QuantityInput from '../components/ui/QuantityInput';
import { PriceFuel } from '../components/ui/FuelGauge';
import { tr } from '../i18n/tr';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { catalogApi, productsApi } from '../api/services';
import { parseError } from '../api/client';
import { useApi } from '../hooks/useApi';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import PageHeader from '../components/ui/PageHeader';
import FormField from '../components/ui/FormField';
import { ErrorState, LoadingState } from '../components/ui/States';
import QuickAddModal from '../components/inventory/QuickAddModal';
import { formatPKR } from '../utils/format';

const EMPTY = {
  name: '', sku: '', categoryId: '', manufacturerId: '', originId: '', unitId: '', quality: 'Aftermarket', description: '',
  salePrice: '', wholesalePrice: '', costPrice: '', minimumStock: '0', rackLocation: '', openingStock: '0',
  barcodes: [''], partNumbers: [{ partNumber: '', numberType: 'OEM' }], compatibilities: [],
};
const EMPTY_FIT = { vehicleBrandId: '', vehicleModelId: '', yearFrom: '', yearTo: '', engine: '' };

const toNumber = (v) => (v === '' || v === null || v === undefined ? undefined : Number(v));

export default function ProductForm() {
  const { id } = useParams(); // present when editing
  const editing = !!id;
  const navigate = useNavigate();
  const { can } = useAuth();
  const toast = useToast();
  const showCost = can('cost.view');

  const lookups = useApi(() => catalogApi.all(), []);
  const existing = useApi(() => (editing ? productsApi.get(id) : Promise.resolve(null)), [id]);

  const [form, setForm] = useState(EMPTY);
  const [fit, setFit] = useState(EMPTY_FIT);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [busy, setBusy] = useState(false);
  const [quickAdd, setQuickAdd] = useState(null); // 'category' | 'manufacturer' | 'model'

  // Default unit = first unit in list
  useEffect(() => {
    if (!editing && lookups.data && !form.unitId) setForm((f) => ({ ...f, unitId: lookups.data.units[0]?.id || '' }));
  }, [lookups.data, editing, form.unitId]);

  // Fill the form when editing
  useEffect(() => {
    const p = existing.data;
    if (!p) return;
    setForm({
      name: p.name, sku: p.sku, categoryId: p.categoryId, manufacturerId: p.manufacturerId || '', originId: p.originId || '', unitId: p.unitId,
      quality: p.quality, description: p.description || '', salePrice: String(p.salePrice), wholesalePrice: p.wholesalePrice ?? '',
      costPrice: p.costPrice ?? '', minimumStock: String(p.minimumStock), rackLocation: p.rackLocation || '', openingStock: '0',
      barcodes: p.barcodes.length ? p.barcodes.map((b) => b.barcode) : [''],
      partNumbers: p.partNumbers.length ? p.partNumbers.map((x) => ({ partNumber: x.partNumber, numberType: x.numberType })) : [{ partNumber: '', numberType: 'OEM' }],
      compatibilities: p.compatibilities.map((c) => ({ vehicleModelId: c.vehicleModelId, yearFrom: c.yearFrom ?? '', yearTo: c.yearTo ?? '', engine: c.engine || '' })),
    });
  }, [existing.data]);

  const set = (key) => (e) => { setForm((f) => ({ ...f, [key]: e.target.value })); setErrors((x) => ({ ...x, [key]: undefined })); };

  // ---- small helpers for the list fields
  const setBarcode = (i, value) => setForm((f) => ({ ...f, barcodes: f.barcodes.map((b, n) => (n === i ? value : b)) }));
  const setPart = (i, key, value) => setForm((f) => ({ ...f, partNumbers: f.partNumbers.map((p, n) => (n === i ? { ...p, [key]: value } : p)) }));

  const modelName = (modelId) => {
    for (const b of lookups.data?.vehicleBrands || []) {
      const m = b.models.find((x) => x.id === modelId);
      if (m) return `${b.name} ${m.name}`;
    }
    return 'Vehicle';
  };

  const addFitment = () => {
    if (!fit.vehicleModelId) { toast.error(tr('Select a vehicle make and model first.')); return; }
    if (fit.yearFrom && fit.yearTo && Number(fit.yearFrom) > Number(fit.yearTo)) { toast.error(tr('"Year from" cannot be after "year to".')); return; }
    setForm((f) => ({ ...f, compatibilities: [...f.compatibilities, { vehicleModelId: fit.vehicleModelId, yearFrom: fit.yearFrom, yearTo: fit.yearTo, engine: fit.engine }] }));
    setFit(EMPTY_FIT);
  };

  // ---- validation (the server checks everything again)
  const validate = () => {
    const er = {};
    if (form.name.trim().length < 2) er.name = tr('Enter the product name.');
    if (!/^[A-Za-z0-9._/-]{2,40}$/.test(form.sku)) er.sku = tr('Shop code: 2-40 letters or digits (dash and slash are fine).');
    if (!form.categoryId) er.categoryId = tr('Select a category.');
    if (!form.unitId) er.unitId = tr('Select a unit.');
    if (form.salePrice === '' || Number(form.salePrice) < 0 || Number.isNaN(Number(form.salePrice))) er.salePrice = tr('Enter the retail sale price.');
    for (const key of ['wholesalePrice', 'costPrice', 'minimumStock', 'openingStock']) {
      if (form[key] !== '' && (Number(form[key]) < 0 || Number.isNaN(Number(form[key])))) er[key] = 'Must be 0 or more.';
    }
    for (const key of ['minimumStock', 'openingStock']) {
      if (!Number.isSafeInteger(Number(form[key]))) er[key] = tr('Enter a whole number.');
    }
    setErrors(er);
    return Object.keys(er).length === 0;
  };

  const buildBody = () => {
    const body = {
      name: form.name.trim(), categoryId: form.categoryId, manufacturerId: form.manufacturerId || null, originId: form.originId || null,
      unitId: form.unitId, quality: form.quality, description: form.description || undefined, salePrice: Number(form.salePrice),
      wholesalePrice: toNumber(form.wholesalePrice), minimumStock: toNumber(form.minimumStock) ?? 0, rackLocation: form.rackLocation || undefined,
      barcodes: form.barcodes.map((b) => b.trim()).filter(Boolean),
      partNumbers: form.partNumbers.filter((p) => p.partNumber.trim()).map((p) => ({ partNumber: p.partNumber.trim(), numberType: p.numberType })),
      compatibilities: form.compatibilities.map((c) => ({ vehicleModelId: c.vehicleModelId, yearFrom: toNumber(c.yearFrom), yearTo: toNumber(c.yearTo), engine: c.engine || undefined })),
    };
    if (showCost) body.costPrice = toNumber(form.costPrice) ?? 0;
    if (!editing) { body.sku = form.sku.trim(); body.openingStock = toNumber(form.openingStock) ?? 0; }
    return body;
  };

  const save = async (addAnother = false) => {
    setServerError('');
    if (!validate()) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    setBusy(true);
    try {
      if (editing) {
        await productsApi.update(id, buildBody());
        toast.success(tr('Product updated.'));
        navigate(`/inventory/${id}`);
      } else {
        const saved = await productsApi.create(buildBody());
        toast.success(tr('{v0} added to inventory.', { v0: saved.name }));
        if (addAnother) { setForm({ ...EMPTY, unitId: form.unitId }); window.scrollTo({ top: 0, behavior: 'smooth' }); }
        else navigate(`/inventory/${saved.id}`);
      }
    } catch (err) {
      const p = parseError(err);
      setServerError([p.message, ...p.details].join(' • '));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setBusy(false);
    }
  };

  const cls = (k) => (errors[k] ? 'input-error' : '');
  const L = lookups.data;
  const brandModels = L?.vehicleBrands.find((b) => b.id === fit.vehicleBrandId)?.models || [];


  if ((lookups.loading && !L) || (editing && existing.loading && !existing.data)) return <div className="card"><LoadingState label={tr('Loading form…')} /></div>;
  if (lookups.error || existing.error) return <div className="card"><ErrorState error={lookups.error || existing.error} onRetry={() => { lookups.reload(); existing.reload(); }} /></div>;

  return (
    <>
      <Link to={editing ? `/inventory/${id}` : '/inventory'} className="mb-3 inline-flex items-center gap-1 text-label-md text-primary-container hover:underline">
        <span className="material-symbols-outlined text-[18px] rtl:rotate-180">arrow_back</span>{tr('Back to')}{' '}{editing ? 'product' : tr('Inventory')}
      </Link>
      <PageHeader title={editing ? tr('Edit Spare Part') : tr('Add New Spare Part')}
        subtitle={tr('Add a spare part with its number, the vehicles it fits and its price.')}
        actions={
          <>
            <Link to="/inventory" className="btn-secondary">{tr('Cancel')}</Link>
            {!editing && <button className="btn-secondary" disabled={busy} onClick={() => save(true)}>{tr('Save & Add Another')}</button>}
            <button className="btn-primary" disabled={busy} onClick={() => save(false)}><span className="material-symbols-outlined">check_circle</span>{busy ? tr('Saving…') : tr('Save Product')}</button>
          </>
        } />

      {serverError && <div role="alert" className="mb-4 rounded-lg border border-bad-line bg-bad-bg p-3 text-body-sm text-bad-fg">{serverError}</div>}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6">
          {/* 1. Basic information */}
          <section className="card space-y-4 p-5">
            <h2 className="flex items-center gap-2 text-headline-sm"><span className="material-symbols-outlined text-primary-container">directions_car</span>{tr('Basic Information')}</h2>
            <FormField label={tr('Part name / description')} error={errors.name} required>
              {(p) => <input {...p} className={`input ${cls('name')}`} value={form.name} onChange={set('name')} placeholder={tr('e.g. Front Ceramic Brake Pads - Heavy Duty')} />}
            </FormField>
            <div className="grid gap-4 md:grid-cols-2">
              <FormField label={tr('Shop code')} error={errors.sku} hint={editing ? tr('The shop code cannot be changed.') : undefined} required
                trailing={!editing && <button type="button" className="text-label-md text-primary-container hover:underline" onClick={() => setForm((f) => ({ ...f, sku: `SKU-${Date.now().toString().slice(-7)}` }))}>{tr('Make one for me')}</button>}>
                {(p) => <input {...p} className={`input font-mono ${cls('sku')}`} value={form.sku} onChange={set('sku')} disabled={editing} placeholder={tr('e.g. BRK-001')} />}
              </FormField>
              <FormField label={tr('Category')} error={errors.categoryId} required
                trailing={can('product.create') && <button type="button" className="text-label-md text-primary-container hover:underline" onClick={() => setQuickAdd('category')}>{tr('+ New Category')}</button>}>
                {(p) => (
                  <select {...p} className={`input ${cls('categoryId')}`} value={form.categoryId} onChange={set('categoryId')}>
                    <option value="">{tr('Select category…')}</option>{L.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                )}
              </FormField>
              <FormField label={tr('Brand / manufacturer')} trailing={<button type="button" className="text-label-md text-primary-container hover:underline" onClick={() => setQuickAdd('manufacturer')}>{tr('+ New Brand')}</button>}>
                {(p) => (
                  <select {...p} className="input" value={form.manufacturerId} onChange={set('manufacturerId')}>
                    <option value="">{tr('None')}</option>{L.manufacturers.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                  </select>
                )}
              </FormField>
              <FormField label={tr('Quality / grade tier')} required>
                {(p) => <select {...p} className="input" value={form.quality} onChange={set('quality')}><option>{tr('Genuine')}</option><option>{tr('OEM')}</option><option>{tr('Aftermarket')}</option></select>}
              </FormField>
            </div>
            <FormField label={tr('Technical notes')}>
              {(p) => <textarea {...p} rows={3} className="input !h-auto py-2" value={form.description} onChange={set('description')} maxLength={1000} />}
            </FormField>
          </section>

          {/* 2. Identification */}
          <section className="card space-y-4 p-5">
            <h2 className="flex items-center gap-2 text-headline-sm"><span className="material-symbols-outlined text-primary-container">qr_code_2</span>{tr('Barcodes & Part Numbers')}</h2>
            <div>
              <p className="label">{tr('Barcodes (EAN-13 / UPC)')}</p>
              {form.barcodes.map((b, i) => (
                <div key={i} className="mb-2 flex gap-2">
                  <input aria-label={tr('Barcode {v0}', { v0: i + 1 })} className="input font-mono" value={b} onChange={(e) => setBarcode(i, e.target.value)} placeholder={tr('Scan or type barcode')} />
                  {form.barcodes.length > 1 && <button type="button" className="btn-ghost !px-2" aria-label={tr('Remove barcode')} onClick={() => setForm((f) => ({ ...f, barcodes: f.barcodes.filter((_, n) => n !== i) }))}><span className="material-symbols-outlined">close</span></button>}
                </div>
              ))}
              <button type="button" className="text-label-md text-primary-container hover:underline" onClick={() => setForm((f) => ({ ...f, barcodes: [...f.barcodes, ''] }))}>{tr('+ Add another barcode')}</button>
            </div>
            <div>
              <p className="label">{tr('Company part numbers')}</p>
              {form.partNumbers.map((p, i) => (
                <div key={i} className="mb-2 flex gap-2">
                  <select aria-label={tr('Part number type')} className="input !w-32" value={p.numberType} onChange={(e) => setPart(i, 'numberType', e.target.value)}><option>{tr('OEM')}</option><option>{tr('Internal')}</option><option>{tr('Alternate')}</option></select>
                  <input aria-label={tr('Part number {v0}', { v0: i + 1 })} className="input font-mono" value={p.partNumber} onChange={(e) => setPart(i, 'partNumber', e.target.value)} placeholder="e.g. 04465-02220" />
                  {form.partNumbers.length > 1 && <button type="button" className="btn-ghost !px-2" aria-label={tr('Remove part number')} onClick={() => setForm((f) => ({ ...f, partNumbers: f.partNumbers.filter((_, n) => n !== i) }))}><span className="material-symbols-outlined">close</span></button>}
                </div>
              ))}
              <button type="button" className="text-label-md text-primary-container hover:underline" onClick={() => setForm((f) => ({ ...f, partNumbers: [...f.partNumbers, { partNumber: '', numberType: 'Alternate' }] }))}>{tr('+ Add cross-reference number')}</button>
            </div>
          </section>

          {/* 3. Vehicle fitment */}
          <section className="card space-y-4 p-5">
            <h2 className="flex items-center gap-2 text-headline-sm"><span className="material-symbols-outlined text-success">garage</span>{tr('Vehicle Compatibility')}
              <span className="badge-success">{tr('{v0} fitments', { v0: form.compatibilities.length })}</span></h2>
            {form.compatibilities.map((c, i) => (
              <div key={i} className="flex items-center justify-between gap-3 rounded-lg border border-line bg-subtle p-3">
                <div><p className="text-label-lg">{modelName(c.vehicleModelId)}</p>
                  <p className="text-body-sm text-muted">{c.yearFrom || c.yearTo ? `${c.yearFrom || '…'} – ${c.yearTo || '…'}` : tr('All years')}{c.engine ? ` • ${c.engine}` : ''}</p></div>
                <button type="button" className="btn-ghost !px-2" aria-label={tr('Remove fitment')} onClick={() => setForm((f) => ({ ...f, compatibilities: f.compatibilities.filter((_, n) => n !== i) }))}><span className="material-symbols-outlined">close</span></button>
              </div>
            ))}
            <div className="rounded-lg bg-info-bg p-4">
              <p className="mb-3 text-label-sm uppercase text-muted">{tr('Add new vehicle match')}</p>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <select aria-label={tr('Make')} className="input" value={fit.vehicleBrandId} onChange={(e) => setFit({ ...fit, vehicleBrandId: e.target.value, vehicleModelId: '' })}>
                  <option value="">{tr('Make…')}</option>{L.vehicleBrands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
                <select aria-label={tr('Model')} className="input" value={fit.vehicleModelId} onChange={(e) => setFit({ ...fit, vehicleModelId: e.target.value })} disabled={!fit.vehicleBrandId}>
                  <option value="">{tr('Model…')}</option>{brandModels.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
                <input aria-label={tr('Year from')} type="number" className="input" placeholder={tr('From year')} value={fit.yearFrom} onChange={(e) => setFit({ ...fit, yearFrom: e.target.value })} />
                <input aria-label={tr('Year to')} type="number" className="input" placeholder={tr('To year')} value={fit.yearTo} onChange={(e) => setFit({ ...fit, yearTo: e.target.value })} />
                <input aria-label={tr('Engine')} className="input" placeholder={tr('Engine / trim')} value={fit.engine} onChange={(e) => setFit({ ...fit, engine: e.target.value })} />
              </div>
              <div className="mt-3 flex gap-2">
                <button type="button" className="btn-primary" onClick={addFitment}><span className="material-symbols-outlined">add_link</span>{tr('Add Link')}</button>
                {fit.vehicleBrandId && <button type="button" className="btn-secondary" onClick={() => setQuickAdd('model')}>{tr('+ New model for this make')}</button>}
              </div>
            </div>
          </section>

          {/* 4. Storage */}
          <section className="card space-y-4 p-5">
            <h2 className="flex items-center gap-2 text-headline-sm"><span className="material-symbols-outlined text-primary-container">warehouse</span>{tr('Storage, Origin & Unit')}</h2>
            <div className="grid gap-4 md:grid-cols-3">
              <FormField label={tr('Country of origin')}>{(p) => <select {...p} className="input" value={form.originId} onChange={set('originId')}><option value="">{tr('Unknown')}</option>{L.origins.map((o) => <option key={o.id} value={o.id}>{o.countryName}</option>)}</select>}</FormField>
              <FormField label={tr('Unit of measure')} error={errors.unitId} required>{(p) => <select {...p} className={`input ${cls('unitId')}`} value={form.unitId} onChange={set('unitId')}>{L.units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>}</FormField>
              <FormField label={tr('Rack / bin location')}>{(p) => <input {...p} className="input" value={form.rackLocation} onChange={set('rackLocation')} placeholder={tr('e.g. A-14 / Shelf 3')} />}</FormField>
            </div>
          </section>
        </div>

        {/* Right column */}
        <aside className="space-y-6">
          <section className="card space-y-4 p-5">
            <h2 className="flex items-center gap-2 text-headline-sm"><span className="material-symbols-outlined text-success">payments</span>{tr('Pricing & Margins')}</h2>
            {showCost ? (
              <FormField label={tr('Purchase / landed cost (PKR)')} error={errors.costPrice} hint={tr('Hidden from POS and from staff without cost permission.')}>
                {(p) => <input {...p} type="number" min="0" className={`input ${cls('costPrice')}`} value={form.costPrice} onChange={set('costPrice')} />}
              </FormField>
            ) : <p className="rounded bg-line-soft p-3 text-body-sm text-muted">{tr('Buying price is private. Only the owner can see it.')}</p>}
            <FormField label={tr('Counter retail price (PKR)')} error={errors.salePrice} required>{(p) => <input {...p} type="number" min="0" className={`input ${cls('salePrice')}`} value={form.salePrice} onChange={set('salePrice')} />}</FormField>
            <FormField label={tr('Wholesale / mechanic price (PKR)')} error={errors.wholesalePrice}>{(p) => <input {...p} type="number" min="0" className={`input ${cls('wholesalePrice')}`} value={form.wholesalePrice} onChange={set('wholesalePrice')} />}</FormField>
            {showCost && Number(form.costPrice) > 0 && (form.salePrice !== '' || form.wholesalePrice !== '') && (
              <div className="fuel-block rounded-lg bg-subtle px-3">
                <PriceFuel cost={form.costPrice} price={form.salePrice} />
                <PriceFuel cost={form.costPrice} price={form.wholesalePrice} title={tr('Wholesale markup')} />
              </div>
            )}
            {showCost && form.costPrice !== '' && Number(form.costPrice) === 0 && form.salePrice !== '' && (
              <p className="text-body-sm text-muted">{tr('Estimated profit per unit')} · {formatPKR(form.salePrice)}</p>
            )}
            <FormField label={tr('Reorder warning level')} error={errors.minimumStock} hint={tr('Shown as Low stock below this quantity.')}>{(p) => <QuantityInput {...p} className={`input ${cls('minimumStock')}`} value={form.minimumStock} onChange={set('minimumStock')} />}</FormField>
          </section>

          {!editing ? (
            <section className="card space-y-4 p-5">
              <h2 className="flex items-center gap-2 text-headline-sm"><span className="material-symbols-outlined text-primary-container">fact_check</span>{tr('Opening Physical Stock')}</h2>
              <p className="rounded bg-info-bg p-3 text-body-sm text-info-fg">{tr('Opening stock creates the first stock movement. Later additions must come through Purchases or a stock adjustment.')}</p>
              <FormField label={tr('Opening quantity')} error={errors.openingStock}>{(p) => <QuantityInput {...p} className={`input ${cls('openingStock')}`} value={form.openingStock} onChange={set('openingStock')} />}</FormField>
              {showCost && form.costPrice && form.openingStock ? <p className="text-body-sm text-muted">{tr('Stock value at cost:')}{' '}<strong className="text-ink">{formatPKR(Number(form.costPrice) * Number(form.openingStock))}</strong></p> : null}
            </section>
          ) : (
            <section className="card p-5 text-body-sm text-muted">
              <span className="material-symbols-outlined mb-1 block text-warning">info</span>
              {tr('Stock quantity cannot be edited here. Use')}{' '}<Link to={`/inventory/stock?productId=${id}`} className="text-primary-container underline">{tr('Stock Adjustment')}</Link>{' '}{tr('so every change is recorded.')}
            </section>
          )}
        </aside>
      </div>

      <QuickAddModal open={quickAdd === 'category'} title={tr('New category')} label={tr('Category name')} onClose={() => setQuickAdd(null)}
        onSave={async (name) => { const c = await catalogApi.createCategory(name); await lookups.reload(); setForm((f) => ({ ...f, categoryId: c.id })); toast.success(tr('Category added.')); }} />
      <QuickAddModal open={quickAdd === 'manufacturer'} title={tr('New brand / manufacturer')} label={tr('Brand name')} onClose={() => setQuickAdd(null)}
        onSave={async (name) => { const m = await catalogApi.createManufacturer(name); await lookups.reload(); setForm((f) => ({ ...f, manufacturerId: m.id })); toast.success(tr('Brand added.')); }} />
      <QuickAddModal open={quickAdd === 'model'} title={tr('New vehicle model')} label={tr('Model name')} onClose={() => setQuickAdd(null)}
        onSave={async (name) => { const m = await catalogApi.createVehicleModel(fit.vehicleBrandId, name); await lookups.reload(); setFit((f) => ({ ...f, vehicleModelId: m.id })); toast.success(tr('Model added.')); }} />
    </>
  );
}
