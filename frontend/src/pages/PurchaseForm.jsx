import QuantityInput from '../components/ui/QuantityInput';
import { tr } from '../i18n/tr';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { purchasesApi, suppliersApi } from '../api/services';
import { parseError } from '../api/client';
import { useApi } from '../hooks/useApi';
import { usePurchaseTotals } from '../hooks/usePurchaseTotals';
import { useToast } from '../context/ToastContext';
import PageHeader from '../components/ui/PageHeader';
import FormField from '../components/ui/FormField';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import { ErrorState, LoadingState } from '../components/ui/States';
import ProductPicker from '../components/purchases/ProductPicker';
import { formatPKR } from '../utils/format';
import { PAYMENT_METHODS } from '../utils/purchase';

const today = () => new Date().toLocaleDateString('en-CA');

/**
 * New purchase bill / edit a draft.
 * Totals shown here are a live preview; the server recalculates everything when saving.
 * "Save draft" changes nothing in stock. "Post purchase" receives the goods.
 */
export default function PurchaseForm() {
  const { id } = useParams(); // present when editing a draft
  const editing = !!id;
  const [search] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();

  const suppliers = useApi(() => suppliersApi.list({ status: 'active', limit: 100 }), []);
  const existing = useApi(() => (editing ? purchasesApi.get(id) : Promise.resolve(null)), [id]);

  const [head, setHead] = useState({ supplierId: search.get('supplierId') || '', supplierInvoiceNo: '', purchaseDate: today(), notes: '' });
  const [lines, setLines] = useState([]); // { productId, name, sku, onShelf, quantity, unitCost }
  const [money, setMoney] = useState({ discount: '', freight: '', paidAmount: '', paymentMethod: 'CASH' });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [confirmPost, setConfirmPost] = useState(false);

  const totals = usePurchaseTotals(lines, money.discount, money.freight, money.paidAmount);

  // Fill the form when editing a draft
  useEffect(() => {
    const p = existing.data;
    if (!p) return;
    if (p.status !== 'draft') { navigate(`/purchases/${p.id}`, { replace: true }); return; }
    setHead({ supplierId: p.supplierId, supplierInvoiceNo: p.supplierInvoiceNo || '', purchaseDate: p.purchaseDate, notes: p.notes || '' });
    setLines(p.items.map((i) => ({ productId: i.productId, name: i.productName, sku: i.productSku, onShelf: null, quantity: String(i.quantity), unitCost: String(i.unitCost) })));
    setMoney({ discount: p.discount ? String(p.discount) : '', freight: p.freight ? String(p.freight) : '', paidAmount: p.paidAmount ? String(p.paidAmount) : '', paymentMethod: p.paymentMethod || 'CASH' });
  }, [existing.data, navigate]);

  const setH = (key) => (e) => { setHead((h) => ({ ...h, [key]: e.target.value })); setErrors((x) => ({ ...x, [key]: undefined })); };
  const setM = (key) => (e) => { setMoney((m) => ({ ...m, [key]: e.target.value })); setErrors((x) => ({ ...x, [key]: undefined })); };

  const addProduct = (p) => {
    setErrors((x) => ({ ...x, items: undefined }));
    setLines((ls) => {
      const found = ls.find((l) => l.productId === p.id);
      if (found) return ls.map((l) => (l.productId === p.id ? { ...l, quantity: String((Number(l.quantity) || 0) + 1) } : l)); // same product: add 1
      return [...ls, { productId: p.id, name: p.name, sku: p.sku, onShelf: p.currentStock, quantity: '1', unitCost: '' }];
    });
  };
  const setLine = (productId, key, value) => setLines((ls) => ls.map((l) => (l.productId === productId ? { ...l, [key]: value } : l)));
  const removeLine = (productId) => setLines((ls) => ls.filter((l) => l.productId !== productId));

  const validate = () => {
    const er = {};
    if (!head.supplierId) er.supplierId = tr('Select a supplier.');
    if (!head.purchaseDate) er.purchaseDate = tr('Select the bill date.');
    if (lines.length === 0) er.items = tr('Add at least one product.');
    else if (lines.some((l) => !Number.isSafeInteger(Number(l.quantity)) || Number(l.quantity) <= 0)) er.items = tr('Every quantity must be more than 0.');
    else if (lines.some((l) => l.unitCost === '' || Number(l.unitCost) < 0 || Number.isNaN(Number(l.unitCost)))) er.items = tr('Enter a unit cost (0 or more) for every product.');
    if (totals.discountTooHigh) er.discount = tr('Discount is more than the items total.');
    if (totals.paidTooHigh) er.paidAmount = tr('Paid amount is more than the bill total.');
    setErrors(er);
    return Object.keys(er).length === 0;
  };

  // Saves the draft (create or update) and returns it
  const saveDraft = async () => {
    const body = {
      supplierId: head.supplierId, supplierInvoiceNo: head.supplierInvoiceNo.trim(), purchaseDate: head.purchaseDate, notes: head.notes.trim(),
      items: lines.map((l) => ({ productId: l.productId, quantity: Number(l.quantity), unitCost: Number(l.unitCost) })),
      discount: totals.discount, freight: totals.freight, paidAmount: totals.paid, paymentMethod: totals.paid > 0 ? money.paymentMethod : undefined,
    };
    if (!body.supplierInvoiceNo) delete body.supplierInvoiceNo;
    if (!body.notes) delete body.notes;
    return editing ? purchasesApi.update(id, body) : purchasesApi.create(body);
  };

  const run = async (andPost) => {
    setServerError(null);
    if (!validate()) return;
    setBusy(true);
    let saved = null;
    try {
      saved = await saveDraft();
      if (andPost) {
        await purchasesApi.post(saved.id);
        toast.success(tr('Purchase {v0} posted. Stock updated.', { v0: saved.purchaseNumber }));
      } else {
        toast.success(tr('Draft {v0} saved.', { v0: saved.purchaseNumber }));
      }
      navigate(`/purchases/${saved.id}`);
    } catch (err) {
      setServerError(parseError(err));
      // the draft was saved but posting failed: continue editing that draft
      if (saved && !editing) navigate(`/purchases/${saved.id}/edit`, { replace: true });
    } finally {
      setBusy(false);
      setConfirmPost(false);
    }
  };

  if (editing && existing.loading && !existing.data) return <div className="card"><LoadingState rows={6} /></div>;
  if (editing && existing.error && !existing.data) return <div className="card"><ErrorState error={existing.error} onRetry={existing.reload} title={tr('Could not load the draft')} /></div>;

  return (
    <>
      <Link to="/purchases" className="mb-3 inline-flex items-center gap-1 text-label-md text-primary-container hover:underline"><span className="material-symbols-outlined text-[18px] rtl:rotate-180">arrow_back</span>{tr('Back to Purchases')}</Link>
      <PageHeader title={editing ? tr('Edit draft {v0}', { v0: existing.data?.purchaseNumber || '' }) : tr('New Purchase Bill')}
        badges={<span className="badge-warning">{tr('Draft')}</span>}
        subtitle={tr('Choose the supplier, add the parts you received with their quantity and buying price, then post the bill.')} />

      {serverError && (
        <div role="alert" className="mb-4 rounded-lg border border-bad-line bg-bad-bg p-3 text-body-sm text-bad-fg">
          <p className="font-semibold">{serverError.message}</p>
          {serverError.details.length > 0 && <ul className="mt-1 list-disc ps-5">{serverError.details.map((d) => <li key={d}>{d}</li>)}</ul>}
        </div>
      )}

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          <section className="card grid gap-4 p-5 sm:grid-cols-3">
            <FormField label={tr('Supplier')} required error={errors.supplierId} className="sm:col-span-3 lg:col-span-1">
              {(p) => (
                <select {...p} className={`input ${errors.supplierId ? 'input-error' : ''}`} value={head.supplierId} onChange={setH('supplierId')}>
                  <option value="">{suppliers.loading ? tr('Loading suppliers…') : tr('Select supplier')}</option>
                  {suppliers.data?.items.map((s) => <option key={s.id} value={s.id}>{s.name}{s.city ? ` — ${s.city}` : ''}</option>)}
                </select>
              )}
            </FormField>
            <FormField label={tr('Supplier\'s invoice no.')} hint={tr('Printed on the supplier\'s bill')}>
              {(p) => <input {...p} className="input" value={head.supplierInvoiceNo} onChange={setH('supplierInvoiceNo')} placeholder={tr('e.g. KHI-99321')} />}
            </FormField>
            <FormField label={tr('Bill date')} required error={errors.purchaseDate}>
              {(p) => <input {...p} type="date" className={`input ${errors.purchaseDate ? 'input-error' : ''}`} value={head.purchaseDate} onChange={setH('purchaseDate')} />}
            </FormField>
            {suppliers.error && <p className="text-body-sm text-danger sm:col-span-3">{suppliers.error.message}</p>}
          </section>

          <section className="card overflow-visible">
            <div className="border-b border-line p-4">
              <h2 className="mb-3 text-headline-sm">{tr('Items received')}</h2>
              <ProductPicker onPick={addProduct} />
              {errors.items && <p role="alert" className="mt-2 text-body-sm text-danger">{errors.items}</p>}
            </div>
            {lines.length === 0 ? (
              <p className="p-8 text-center text-body-md text-muted">{tr('No items yet. Search a part above to add it to this bill.')}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px]">
                  <thead><tr><th className="th">{tr('Part')}</th><th className="th w-28">{tr('Quantity')}</th><th className="th w-36">{tr('Unit cost (Rs.)')}</th><th className="th text-end">{tr('Line total')}</th><th className="th w-12"><span className="sr-only">{tr('Remove')}</span></th></tr></thead>
                  <tbody className="divide-y divide-line-soft">
                    {lines.map((l, i) => (
                      <tr key={l.productId}>
                        <td className="td"><p className="text-label-lg">{l.name}</p><p className="font-mono text-body-sm text-muted">{l.sku}{l.onShelf !== null && tr(' · On shelf: {v0}', { v0: l.onShelf })}</p></td>
                        <td className="td"><QuantityInput aria-label={tr('Quantity of {v0}', { v0: l.name })} className="input !h-10" value={l.quantity} onChange={(e) => setLine(l.productId, 'quantity', e.target.value)} /></td>
                        <td className="td"><input aria-label={tr('Unit cost of {v0}', { v0: l.name })} type="number" min="0" step="0.01" inputMode="decimal" className="input !h-10" value={l.unitCost} onChange={(e) => setLine(l.productId, 'unitCost', e.target.value)} placeholder="0" /></td>
                        <td className="td whitespace-nowrap text-end text-label-lg tnum">{formatPKR(totals.lineTotals[i])}</td>
                        <td className="td"><button type="button" className="btn-ghost !h-8 !px-2 text-danger" onClick={() => removeLine(l.productId)} aria-label={tr('Remove {v0}', { v0: l.name })}><span className="material-symbols-outlined">delete</span></button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="card p-5">
            <FormField label={tr('Notes (optional)')}>
              {(p) => <textarea {...p} rows={2} className="input !h-auto py-2" value={head.notes} onChange={setH('notes')} placeholder={tr('e.g. Delivered by Bilty no. 4521')} />}
            </FormField>
          </section>
        </div>

        <aside className="card p-5 xl:sticky xl:top-24" aria-label={tr('Bill summary')}>
          <h2 className="mb-4 text-headline-sm">{tr('Bill summary')}</h2>
          <dl className="space-y-3 text-body-md">
            <div className="flex justify-between"><dt className="text-muted">{tr('Items total')}</dt><dd className="tnum">{formatPKR(totals.subtotal)}</dd></div>
            <FormField label={tr('Discount (Rs.)')} error={errors.discount}>
              {(p) => <input {...p} type="number" min="0" step="0.01" inputMode="decimal" className={`input !h-10 ${errors.discount ? 'input-error' : ''}`} value={money.discount} onChange={setM('discount')} placeholder="0" />}
            </FormField>
            <FormField label={tr('Freight / extra cost (Rs.)')}>
              {(p) => <input {...p} type="number" min="0" step="0.01" inputMode="decimal" className="input !h-10" value={money.freight} onChange={setM('freight')} placeholder="0" />}
            </FormField>
            <div className="flex justify-between border-t border-line pt-3 text-headline-sm"><dt>{tr('Bill total')}</dt><dd className="tnum" data-testid="bill-total">{formatPKR(totals.total)}</dd></div>
            <FormField label={tr('Paid now (Rs.)')} error={errors.paidAmount} hint={tr('Leave 0 if the whole bill is on credit.')}>
              {(p) => <input {...p} type="number" min="0" step="0.01" inputMode="decimal" className={`input !h-10 ${errors.paidAmount ? 'input-error' : ''}`} value={money.paidAmount} onChange={setM('paidAmount')} placeholder="0" />}
            </FormField>
            {totals.paid > 0 && (
              <FormField label={tr('Paid by')}>
                {(p) => <select {...p} className="input !h-10" value={money.paymentMethod} onChange={setM('paymentMethod')}>{PAYMENT_METHODS.map(([v, l]) => <option key={v} value={v}>{tr(l)}</option>)}</select>}
              </FormField>
            )}
            <div className="flex justify-between rounded-lg bg-subtle p-3"><dt className="text-label-lg">{tr('Added to what you owe')}</dt><dd className={`text-label-lg tnum ${totals.balance > 0 ? 'text-danger' : ''}`} data-testid="bill-balance">{formatPKR(Math.max(totals.balance, 0))}</dd></div>
          </dl>
          <div className="mt-5 grid gap-2">
            <button className="btn-primary" disabled={busy} onClick={() => { if (validate()) setConfirmPost(true); }}><span className="material-symbols-outlined">inventory</span>{tr('Post purchase')}</button>
            <button className="btn-secondary" disabled={busy} onClick={() => run(false)}>{busy ? tr('Saving…') : tr('Save as draft')}</button>
            <Link to="/purchases" className="btn-ghost">{tr('Cancel')}</Link>
          </div>
          <p className="mt-3 text-body-sm text-muted">{tr('Totals are checked again by the server when you save.')}</p>
        </aside>
      </div>

      <ConfirmDialog open={confirmPost} busy={busy} title={tr('Post this purchase?')}
        message={tr('Stock of {v0} product{v1} will go up and {v2} will be added to what you owe the supplier. A posted bill cannot be edited — it can only be cancelled.', { v0: lines.length, v1: lines.length === 1 ? '' : 's', v2: formatPKR(Math.max(totals.balance, 0)) })}
        confirmLabel={tr('Post purchase')} onConfirm={() => run(true)} onCancel={() => setConfirmPost(false)} />
    </>
  );
}
