import { tr } from '../../i18n/tr';
import { useEffect, useState } from 'react';
import { suppliersApi } from '../../api/services';
import { parseError } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import Modal from '../ui/Modal';
import FormField from '../ui/FormField';

const EMPTY = { name: '', contactPerson: '', phone: '', city: '', address: '', openingBalance: '', notes: '' };
const PHONE_RULE = /^[0-9+()\-\s]{7,20}$/;

/** Add / edit a supplier. The opening balance can only be typed when adding (it becomes the first ledger row). */
export default function SupplierFormModal({ open, supplier, onClose, onSaved }) {
  const editing = !!supplier;
  const toast = useToast();
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setServerError(null);
    setForm(supplier ? { ...EMPTY, name: supplier.name, contactPerson: supplier.contactPerson || '', phone: supplier.phone, city: supplier.city || '', address: supplier.address || '', notes: supplier.notes || '' } : EMPTY);
  }, [open, supplier]);

  const set = (key) => (e) => { setForm((f) => ({ ...f, [key]: e.target.value })); setErrors((x) => ({ ...x, [key]: undefined })); };

  const validate = () => {
    const er = {};
    if (form.name.trim().length < 2) er.name = tr('Enter the supplier name (at least 2 letters).');
    if (!PHONE_RULE.test(form.phone.trim())) er.phone = tr('Enter a valid phone number, e.g. 0321-1234567.');
    if (!editing && form.openingBalance !== '' && (Number(form.openingBalance) < 0 || Number.isNaN(Number(form.openingBalance)))) er.openingBalance = tr('Must be 0 or more.');
    setErrors(er);
    return Object.keys(er).length === 0;
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    setBusy(true);
    setServerError(null);
    // empty optional fields are not sent
    const body = { name: form.name.trim(), phone: form.phone.trim(), contactPerson: form.contactPerson.trim(), city: form.city.trim(), address: form.address.trim(), notes: form.notes.trim() };
    if (!editing && form.openingBalance !== '') body.openingBalance = Number(form.openingBalance);
    Object.keys(body).forEach((k) => body[k] === '' && delete body[k]);
    try {
      const saved = editing ? await suppliersApi.update(supplier.id, body) : await suppliersApi.create(body);
      toast.success(editing ? tr('{v0} updated.', { v0: saved.name }) : tr('{v0} added.', { v0: saved.name }));
      onSaved?.(saved);
    } catch (err) {
      setServerError(parseError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={busy ? undefined : onClose} title={editing ? tr('Edit supplier') : tr('Add supplier')}
      footer={<>
        <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>{tr('Cancel')}</button>
        <button type="submit" form="supplier-form" className="btn-primary" disabled={busy}>{busy ? tr('Saving…') : editing ? tr('Save changes') : tr('Add supplier')}</button>
      </>}>
      <form id="supplier-form" onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        {serverError && (
          <div role="alert" className="rounded-lg border border-bad-line bg-bad-bg p-3 text-body-sm text-bad-fg sm:col-span-2">
            <p className="font-semibold">{serverError.message}</p>
            {serverError.details.length > 0 && <ul className="mt-1 list-disc ps-5">{serverError.details.map((d) => <li key={d}>{d}</li>)}</ul>}
          </div>
        )}
        <FormField label={tr('Shop / supplier name')} required error={errors.name} className="sm:col-span-2">
          {(p) => <input {...p} className={`input ${errors.name ? 'input-error' : ''}`} value={form.name} onChange={set('name')} placeholder={tr('e.g. Plaza Auto Parts Karachi')} />}
        </FormField>
        <FormField label={tr('Contact person')}>
          {(p) => <input {...p} className="input" value={form.contactPerson} onChange={set('contactPerson')} placeholder={tr('e.g. Haji Farooq')} />}
        </FormField>
        <FormField label={tr('Phone')} required error={errors.phone}>
          {(p) => <input {...p} type="tel" className={`input ${errors.phone ? 'input-error' : ''}`} value={form.phone} onChange={set('phone')} placeholder="0321-8245670" />}
        </FormField>
        <FormField label={tr('City')}>
          {(p) => <input {...p} className="input" value={form.city} onChange={set('city')} placeholder={tr('e.g. Karachi')} />}
        </FormField>
        {!editing && (
          <FormField label={tr('Opening balance (Rs.)')} error={errors.openingBalance} hint={tr('What you already owe this supplier today. It cannot be changed later.')}>
            {(p) => <input {...p} type="number" min="0" step="0.01" inputMode="decimal" className={`input ${errors.openingBalance ? 'input-error' : ''}`} value={form.openingBalance} onChange={set('openingBalance')} placeholder="0" />}
          </FormField>
        )}
        <FormField label={tr('Address')} className="sm:col-span-2">
          {(p) => <input {...p} className="input" value={form.address} onChange={set('address')} placeholder={tr('Shop number, market, road')} />}
        </FormField>
        <FormField label={tr('Notes')} className="sm:col-span-2">
          {(p) => <textarea {...p} rows={2} className="input !h-auto py-2" value={form.notes} onChange={set('notes')} placeholder={tr('Anything useful: payment terms, bank account, etc.')} />}
        </FormField>
      </form>
    </Modal>
  );
}
