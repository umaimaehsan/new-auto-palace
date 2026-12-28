import JazzCashAccount from './JazzCashAccount';
import { CreditFuel } from '../ui/FuelGauge';
import { tr } from '../../i18n/tr';
import { useEffect, useState } from 'react';
import { customersApi } from '../../api/services';
import { parseError } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import Modal from '../ui/Modal';
import FormField from '../ui/FormField';
import { formatPKR } from '../../utils/format';

const today = () => new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD

/** Receive money from a customer. Rule (also checked by the server): not more than he owes. */
export default function ReceivePaymentModal({ open, customer, onClose, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState({ amount: '', method: 'cash', paymentDate: today(), reference: '', note: '' });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState(null);
  const [busy, setBusy] = useState(false);
  const owed = customer?.balance ?? 0;

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setServerError(null);
    setForm({ amount: '', method: 'cash', paymentDate: today(), reference: '', note: '' });
  }, [open]);

  const set = (key) => (e) => { setForm((f) => ({ ...f, [key]: e.target.value })); setErrors((x) => ({ ...x, [key]: undefined })); };
  const amount = Number(form.amount) || 0;

  const validate = () => {
    const er = {};
    if (!(amount > 0)) er.amount = tr('Enter an amount more than 0.');
    else if (amount > owed) er.amount = tr('He owes only {v0}.', { v0: formatPKR(owed) });
    if (!form.paymentDate) er.paymentDate = tr('Select the payment date.');
    setErrors(er);
    return Object.keys(er).length === 0;
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    setBusy(true);
    setServerError(null);
    const body = { amount, method: form.method, paymentDate: form.paymentDate, reference: form.reference.trim(), note: form.note.trim() };
    Object.keys(body).forEach((k) => body[k] === '' && delete body[k]);
    try {
      const res = await customersApi.receivePayment(customer.id, body);
      toast.success(tr('Payment of {v0} received. Balance now {v1}.', { v0: formatPKR(amount), v1: formatPKR(res.balanceAfter) }));
      if (res.emailRequested && res.emailSent === false) toast.info(tr('Payment saved. Email acceptance could not be confirmed; check with the administrator before resending.'));
      onSaved?.(res);
    } catch (err) {
      setServerError(parseError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={busy ? undefined : onClose} title={tr('Receive customer payment')}
      footer={<>
        <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>{tr('Cancel')}</button>
        <button type="submit" form="receive-payment-form" className="btn-primary" disabled={busy || owed <= 0}>{busy ? tr('Saving…') : tr('Save payment')}</button>
      </>}>
      <form id="receive-payment-form" onSubmit={submit} noValidate className="space-y-4">
        <p className="text-body-md text-ink-2">
          {tr('Receiving from')}{' '}<strong>{customer?.name}</strong>{tr('. He owes')}{' '}<strong className={owed > 0 ? 'text-danger' : ''}>{formatPKR(Math.max(owed, 0))}</strong>.
        </p>
        {owed <= 0 && <p role="status" className="rounded-lg border border-ok-line bg-ok-bg p-3 text-body-sm text-ok-fg">{tr('This customer does not owe anything, so there is nothing to receive.')}</p>}
        {serverError && <div role="alert" className="rounded-lg border border-bad-line bg-bad-bg p-3 text-body-sm text-bad-fg">{serverError.message}</div>}

        <FormField label={tr('Amount received (Rs.)')} required error={errors.amount}>
          {(p) => (
            <>
              <input {...p} type="number" min="0" step="0.01" inputMode="decimal" className={`input ${errors.amount ? 'input-error' : ''}`} value={form.amount} onChange={set('amount')} placeholder="0" />
              {owed > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  <button type="button" className="badge-info cursor-pointer" onClick={() => setForm((f) => ({ ...f, amount: String(owed) }))}>{tr('Full {v0}', { v0: formatPKR(owed) })}</button>
                  <button type="button" className="badge-neutral cursor-pointer" onClick={() => setForm((f) => ({ ...f, amount: String(Math.round(owed / 2)) }))}>{tr('Half')}</button>
                </div>
              )}
            </>
          )}
        </FormField>
        {amount > 0 && amount <= owed && (
          <CreditFuel customer={customer} change={-amount} title={tr('Credit after payment')} />
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label={tr('Received by')}>
            {(p) => <select {...p} className="input" value={form.method} onChange={set('method')}><option value="cash">{tr('Cash')}</option><option value="online">{tr('Online (bank / JazzCash / Easypaisa)')}</option></select>}
          </FormField>
          <FormField label={tr('Payment date')} required error={errors.paymentDate}>
            {(p) => <input {...p} type="date" className={`input ${errors.paymentDate ? 'input-error' : ''}`} value={form.paymentDate} onChange={set('paymentDate')} />}
          </FormField>
        </div>
        {form.method === 'online' && <JazzCashAccount />}
        <FormField label={tr('Reference / transaction no. (optional)')}>{(p) => <input {...p} className="input" value={form.reference} onChange={set('reference')} placeholder={tr('e.g. TXN-7721')} />}</FormField>
        <FormField label={tr('Note (optional)')}>{(p) => <input {...p} className="input" value={form.note} onChange={set('note')} placeholder={tr('e.g. Part payment')} />}</FormField>
      </form>
    </Modal>
  );
}
