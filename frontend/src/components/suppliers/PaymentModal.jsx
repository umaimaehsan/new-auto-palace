import { tr } from '../../i18n/tr';
import { useEffect, useState } from 'react';
import { purchasesApi, suppliersApi } from '../../api/services';
import { parseError } from '../../api/client';
import { useApi } from '../../hooks/useApi';
import { useToast } from '../../context/ToastContext';
import Modal from '../ui/Modal';
import FormField from '../ui/FormField';
import { formatPKR } from '../../utils/format';
import { PAYMENT_METHODS } from '../../utils/purchase';

const today = () => new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD

/**
 * Record a payment to a supplier. Optionally pay one open bill.
 * Paying more than we owe is allowed, but the screen warns that the extra becomes an advance.
 */
export default function PaymentModal({ open, supplier, presetPurchaseId, onClose, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState({ amount: '', method: 'CASH', paymentDate: today(), reference: '', note: '', purchaseId: '' });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState(null);
  const [busy, setBusy] = useState(false);

  // Open bills of this supplier (only loaded while the dialog is open)
  const bills = useApi(
    () => (open && supplier ? purchasesApi.list({ supplierId: supplier.id, payment: 'due', limit: 50 }) : Promise.resolve(null)),
    [open, supplier?.id],
  );
  const openBills = bills.data?.items || [];

  // When the caller did not pass the balance (e.g. from a bill page), load the real supplier balance
  const fresh = useApi(
    () => (open && supplier && supplier.balance === undefined ? suppliersApi.get(supplier.id) : Promise.resolve(null)),
    [open, supplier?.id],
  );

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setServerError(null);
    setForm({ amount: '', method: 'CASH', paymentDate: today(), reference: '', note: '', purchaseId: presetPurchaseId || '' });
  }, [open, presetPurchaseId]);

  // When a bill is chosen, suggest paying what is left on it
  useEffect(() => {
    const bill = openBills.find((b) => b.id === form.purchaseId);
    if (bill && !form.amount) setForm((f) => ({ ...f, amount: String(bill.balanceDue) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.purchaseId, bills.data]);

  const set = (key) => (e) => { setForm((f) => ({ ...f, [key]: e.target.value })); setErrors((x) => ({ ...x, [key]: undefined })); };
  const amount = Number(form.amount) || 0;
  const owed = supplier?.balance ?? fresh.data?.balance ?? 0;
  const bill = openBills.find((b) => b.id === form.purchaseId);
  const overBalance = amount > 0 && amount > owed;

  const validate = () => {
    const er = {};
    if (!(amount > 0)) er.amount = tr('Enter an amount more than 0.');
    else if (bill && amount > bill.balanceDue) er.amount = tr('This bill has only {v0} left to pay.', { v0: formatPKR(bill.balanceDue) });
    if (!form.paymentDate) er.paymentDate = tr('Select the payment date.');
    setErrors(er);
    return Object.keys(er).length === 0;
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    setBusy(true);
    setServerError(null);
    const body = { amount, method: form.method, paymentDate: form.paymentDate, reference: form.reference.trim(), note: form.note.trim(), purchaseId: form.purchaseId };
    Object.keys(body).forEach((k) => body[k] === '' && delete body[k]);
    try {
      const res = await suppliersApi.pay(supplier.id, body);
      toast.success(tr('Payment of {v0} recorded.{v1}', { v0: formatPKR(amount), v1: res.advance ? tr(' The extra is kept as an advance.') : '' }));
      onSaved?.(res);
    } catch (err) {
      setServerError(parseError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={busy ? undefined : onClose} title={tr('Record supplier payment')}
      footer={<>
        <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>{tr('Cancel')}</button>
        <button type="submit" form="payment-form" className="btn-primary" disabled={busy}>{busy ? tr('Saving…') : tr('Save payment')}</button>
      </>}>
      <form id="payment-form" onSubmit={submit} noValidate className="space-y-4">
        <p className="text-body-md text-ink-2">
          {tr('Paying')}{' '}<strong>{supplier?.name}</strong>{tr('. You owe them')}{' '}
          <strong className={owed > 0 ? 'text-danger' : ''}>{owed >= 0 ? formatPKR(owed) : tr('nothing (advance of {v0})', { v0: formatPKR(-owed) })}</strong>.
        </p>
        {serverError && <div role="alert" className="rounded-lg border border-bad-line bg-bad-bg p-3 text-body-sm text-bad-fg">{serverError.message}</div>}

        <FormField label={tr('Amount (Rs.)')} required error={errors.amount}>
          {(p) => (
            <>
              <input {...p} type="number" min="0" step="0.01" inputMode="decimal" className={`input ${errors.amount ? 'input-error' : ''}`} value={form.amount} onChange={set('amount')} placeholder="0" />
              {owed > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  <button type="button" className="badge-info cursor-pointer" onClick={() => setForm((f) => ({ ...f, amount: String(owed) }))}>{tr('Pay full {v0}', { v0: formatPKR(owed) })}</button>
                  <button type="button" className="badge-neutral cursor-pointer" onClick={() => setForm((f) => ({ ...f, amount: String(Math.round(owed / 2)) }))}>{tr('Pay half')}</button>
                </div>
              )}
            </>
          )}
        </FormField>

        {overBalance && (
          <p role="status" className="flex items-start gap-2 rounded-lg border border-warn-line bg-warn-bg p-3 text-body-sm text-warn-fg">
            <span className="material-symbols-outlined">warning</span>
            {tr('This is more than you owe ({v0}). The extra {v1} will be kept as an advance with this supplier.', { v0: formatPKR(Math.max(owed, 0)), v1: formatPKR(amount - Math.max(owed, 0)) })}
          </p>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label={tr('Paid by')}>
            {(p) => <select {...p} className="input" value={form.method} onChange={set('method')}>{PAYMENT_METHODS.map(([v, l]) => <option key={v} value={v}>{tr(l)}</option>)}</select>}
          </FormField>
          <FormField label={tr('Payment date')} required error={errors.paymentDate}>
            {(p) => <input {...p} type="date" className={`input ${errors.paymentDate ? 'input-error' : ''}`} value={form.paymentDate} onChange={set('paymentDate')} />}
          </FormField>
        </div>

        <FormField label={tr('Pay a specific bill (optional)')} hint={bills.loading ? tr('Loading bills…') : openBills.length ? undefined : tr('No unpaid bills. The payment will reduce the supplier balance.')}>
          {(p) => (
            <select {...p} className="input" value={form.purchaseId} onChange={set('purchaseId')}>
              <option value="">{tr('Not linked to a bill')}</option>
              {openBills.map((b) => <option key={b.id} value={b.id}>{tr('{v0} — {v1} due', { v0: b.purchaseNumber, v1: formatPKR(b.balanceDue) })}</option>)}
            </select>
          )}
        </FormField>

        <FormField label={tr('Reference / transaction no. (optional)')}>
          {(p) => <input {...p} className="input" value={form.reference} onChange={set('reference')} placeholder={tr('e.g. TXN-99820194')} />}
        </FormField>
        <FormField label={tr('Note (optional)')}>
          {(p) => <input {...p} className="input" value={form.note} onChange={set('note')} placeholder={tr('e.g. Part settlement')} />}
        </FormField>
      </form>
    </Modal>
  );
}
