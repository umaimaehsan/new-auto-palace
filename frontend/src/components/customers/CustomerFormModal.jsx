import { tr } from '../../i18n/tr';
import { useEffect, useState } from 'react';
import { customersApi } from '../../api/services';
import { parseError } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import Modal from '../ui/Modal';
import FormField from '../ui/FormField';
import { CUSTOMER_TYPES, isValidPhone } from '../../utils/customer';

const EMPTY = { name: '', phone: '', email: '', customerType: 'retail', city: '', address: '', creditLimit: '', openingBalance: '', notes: '' };

/**
 * Add / edit a customer.
 * Credit limit and opening balance are shown only to roles with the "customer.credit" permission
 * (the server checks it again). The opening balance can only be typed when adding.
 */
export default function CustomerFormModal({ open, customer, onClose, onSaved }) {
  const editing = !!customer;
  const { can } = useAuth();
  const toast = useToast();
  const canCredit = can('customer.credit');
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setServerError(null);
    setForm(customer
      ? { ...EMPTY, name: customer.name, phone: customer.phone || '', email: customer.email || '', customerType: customer.customerType, city: customer.city || '', address: customer.address || '', creditLimit: String(customer.creditLimit), notes: customer.notes || '' }
      : EMPTY);
  }, [open, customer]);

  const set = (key) => (e) => { setForm((f) => ({ ...f, [key]: e.target.value })); setErrors((x) => ({ ...x, [key]: undefined })); };

  const validate = () => {
    const er = {};
    if (form.name.trim().length < 2) er.name = tr('Enter the customer name (at least 2 letters).');
    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) er.email = tr('Enter a valid email address.');
    if (form.phone.trim() && !isValidPhone(form.phone)) er.phone = tr('Enter a valid number, e.g. 0300-1234567 or +92 300 1234567.');
    for (const key of ['creditLimit', 'openingBalance']) {
      if (form[key] !== '' && (Number(form[key]) < 0 || Number.isNaN(Number(form[key])))) er[key] = 'Must be 0 or more.';
    }
    setErrors(er);
    return Object.keys(er).length === 0;
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    setBusy(true);
    setServerError(null);
    const body = { name: form.name.trim(), phone: form.phone.trim(), email: form.email.trim(), customerType: form.customerType, city: form.city.trim(), address: form.address.trim(), notes: form.notes.trim() };
    if (canCredit && form.creditLimit !== '') body.creditLimit = Number(form.creditLimit);
    if (canCredit && !editing && form.openingBalance !== '') body.openingBalance = Number(form.openingBalance);
    Object.keys(body).forEach((k) => {
      if (body[k] === '') {
        if (editing) body[k] = null; // explicitly clear a previously saved optional field
        else delete body[k];
      }
    });
    try {
      const saved = editing ? await customersApi.update(customer.id, body) : await customersApi.create(body);
      toast.success(editing ? tr('{v0} updated.', { v0: saved.name }) : tr('{v0} added ({v1}).', { v0: saved.name, v1: saved.code }));
      onSaved?.(saved);
    } catch (err) {
      setServerError(parseError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={busy ? undefined : onClose} title={editing ? tr('Edit customer') : tr('Add customer')}
      footer={<>
        <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>{tr('Cancel')}</button>
        <button type="submit" form="customer-form" className="btn-primary" disabled={busy}>{busy ? tr('Saving…') : editing ? tr('Save changes') : tr('Add customer')}</button>
      </>}>
      <form id="customer-form" onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        {serverError && (
          <div role="alert" className="rounded-lg border border-bad-line bg-bad-bg p-3 text-body-sm text-bad-fg sm:col-span-2">
            <p className="font-semibold">{serverError.message}</p>
            {serverError.details.length > 0 && <ul className="mt-1 list-disc ps-5">{serverError.details.map((d) => <li key={d}>{d}</li>)}</ul>}
          </div>
        )}
        <FormField label={tr('Customer / workshop name')} required error={errors.name} className="sm:col-span-2">
          {(p) => <input {...p} className={`input ${errors.name ? 'input-error' : ''}`} value={form.name} onChange={set('name')} placeholder={tr('e.g. Tariq Motors Workshop')} />}
        </FormField>
        <FormField label={tr('Mobile number')} error={errors.phone} hint={tr('Optional, but it must be different for every customer.')}>
          {(p) => <input {...p} type="tel" className={`input ${errors.phone ? 'input-error' : ''}`} value={form.phone} onChange={set('phone')} placeholder="0300-1234567" />}
        </FormField>
        <FormField label={tr('Email address')} error={errors.email} hint={tr('Optional. Used for invoice and payment receipts.')}>
          {(p) => <input {...p} type="email" autoComplete="email" className={`input ${errors.email ? 'input-error' : ''}`} value={form.email} onChange={set('email')} placeholder={tr('customer@example.com')} />}
        </FormField>
        <FormField label={tr('Customer type')} required>
          {(p) => <select {...p} className="input" value={form.customerType} onChange={set('customerType')}>{CUSTOMER_TYPES.map(([v, l]) => <option key={v} value={v}>{tr(l)}</option>)}</select>}
        </FormField>
        <FormField label={tr('City')}>{(p) => <input {...p} className="input" value={form.city} onChange={set('city')} placeholder={tr('e.g. Lahore')} />}</FormField>
        <FormField label={tr('Address')}>{(p) => <input {...p} className="input" value={form.address} onChange={set('address')} placeholder={tr('Shop number, market, road')} />}</FormField>
        {canCredit && (
          <FormField label={tr('Credit limit (Rs.)')} error={errors.creditLimit} hint={tr('The most this customer may owe. 0 = no udhaar.')}>
            {(p) => <input {...p} type="number" min="0" step="0.01" inputMode="decimal" className={`input ${errors.creditLimit ? 'input-error' : ''}`} value={form.creditLimit} onChange={set('creditLimit')} placeholder="0" />}
          </FormField>
        )}
        {canCredit && !editing && (
          <FormField label={tr('Opening balance (Rs.)')} error={errors.openingBalance} hint={tr('What he already owes today. It cannot be changed later.')}>
            {(p) => <input {...p} type="number" min="0" step="0.01" inputMode="decimal" className={`input ${errors.openingBalance ? 'input-error' : ''}`} value={form.openingBalance} onChange={set('openingBalance')} placeholder="0" />}
          </FormField>
        )}
        {!canCredit && <p className="rounded-lg bg-line-soft p-3 text-body-sm text-muted sm:col-span-2">{tr('Credit limit and opening balance can only be set by a manager or the owner.')}</p>}
        <FormField label={tr('Notes')} className="sm:col-span-2">
          {(p) => <textarea {...p} rows={2} className="input !h-auto py-2" value={form.notes} onChange={set('notes')} placeholder={tr('Anything useful: workshop owner name, payment habits…')} />}
        </FormField>
      </form>
    </Modal>
  );
}
