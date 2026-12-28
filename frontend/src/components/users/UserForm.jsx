import { tr } from '../../i18n/tr';
import { useEffect, useState } from 'react';
import { usersApi } from '../../api/services';
import { parseError } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import FormField from '../ui/FormField';
import { PASSWORD_HINT, PASSWORD_RULE, generatePassword } from '../../utils/format';
import { useDebounce } from '../../hooks/useDebounce';

const EMPTY = { fullName: '', username: '', phone: '', email: '', employeeCode: '', roleId: '', assignedWorkstation: '', password: '', mustChangePassword: true };

/** Controlled create/edit form with client-side validation (backend DTOs re-validate everything). */
export default function UserForm({ user, roles, workstations, onSaved, onCancel }) {
  const editing = !!user;
  const toast = useToast();
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [available, setAvailable] = useState(null);
  const debouncedUsername = useDebounce(form.username, 400);

  useEffect(() => {
    setErrors({}); setServerError(null); setAvailable(null);
    setForm(user ? { ...EMPTY, fullName: user.fullName, username: user.username, phone: user.phone || '', email: user.email || '', employeeCode: user.employeeCode || '', roleId: user.roleId, assignedWorkstation: user.assignedWorkstation || '' } : { ...EMPTY, roleId: roles[roles.length - 2]?.id || '' });
  }, [user, roles]);

  useEffect(() => {
    if (editing || !/^[a-z0-9._-]{3,30}$/.test(debouncedUsername)) { setAvailable(null); return; }
    usersApi.usernameAvailable(debouncedUsername).then((r) => setAvailable(r.available)).catch(() => setAvailable(null));
  }, [debouncedUsername, editing]);

  const set = (k) => (e) => { setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })); setErrors((x) => ({ ...x, [k]: undefined })); };

  const validate = () => {
    const er = {};
    if (form.fullName.trim().length < 2) er.fullName = tr('Enter the full name (at least 2 characters).');
    if (!editing && !/^[a-z0-9._-]{3,30}$/.test(form.username)) er.username = tr('3-30 characters: lowercase letters, digits, dot, dash, underscore.');
    if (!editing && available === false) er.username = tr('This username is already taken.');
    if (form.email && !/^\S+@\S+\.\S+$/.test(form.email)) er.email = tr('Enter a valid email address.');
    if (form.phone && !/^\+?[0-9][0-9\s-]{6,19}$/.test(form.phone)) er.phone = tr('Enter a valid phone number, e.g. +92 300 1234567.');
    if (!form.roleId) er.roleId = tr('Select a role.');
    if (!editing && !PASSWORD_RULE.test(form.password)) er.password = tr(PASSWORD_HINT);
    setErrors(er);
    return !Object.keys(er).length;
  };

  const submit = async (e) => {
    e.preventDefault();
    setServerError(null);
    if (!validate()) return;
    setBusy(true);
    const body = { fullName: form.fullName.trim(), phone: form.phone.trim() || null, email: form.email.trim() || null, employeeCode: form.employeeCode.trim() || null, roleId: form.roleId, assignedWorkstation: form.assignedWorkstation || null };
    try {
      const saved = editing ? await usersApi.update(user.id, body) : await usersApi.create({ ...body, username: form.username, password: form.password, mustChangePassword: form.mustChangePassword });
      toast.success(editing ? tr('{v0} updated.', { v0: saved.fullName }) : tr('{v0} created. Share the temporary password in person.', { v0: saved.fullName }));
      onSaved(saved);
    } catch (err) {
      const p = parseError(err);
      setServerError([p.message, ...p.details].join(' • '));
    } finally { setBusy(false); }
  };

  const err = (k) => (errors[k] ? 'input-error' : '');
  return (
    <form onSubmit={submit} noValidate className="card space-y-4 p-5" aria-label={editing ? tr('Edit staff member') : tr('Add new staff member')}>
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-headline-sm"><span className="material-symbols-outlined text-primary-container">{editing ? 'edit' : 'person_add'}</span>{editing ? tr('Edit Staff') : tr('Add New Staff')}</h2>
        {editing && <button type="button" className="btn-ghost !h-8" onClick={onCancel}>{tr('Cancel')}</button>}
      </div>
      {serverError && <div role="alert" className="rounded-lg border border-bad-line bg-bad-bg p-3 text-body-sm text-bad-fg">{serverError}</div>}

      <FormField label={tr('Full name')} error={errors.fullName} required>
        {(p) => <input {...p} className={`input ${err('fullName')}`} value={form.fullName} onChange={set('fullName')} placeholder={tr('e.g. Muhammad Aslam')} />}
      </FormField>
      <FormField label={tr('Username')} error={errors.username} required
        hint={editing ? tr('Username cannot be changed.') : undefined}
        trailing={!editing && available !== null && <span className={`text-label-sm ${available ? 'text-success' : 'text-danger'}`}>{available ? tr('✓ Available') : tr('✗ Taken')}</span>}>
        {(p) => <input {...p} className={`input font-mono ${err('username')}`} value={form.username} onChange={(e) => { set('username')({ target: { value: e.target.value.toLowerCase() } }); }} disabled={editing} placeholder={tr('aslam.pos03')} autoComplete="off" />}
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1">
        <FormField label={tr('Mobile number')} error={errors.phone}>
          {(p) => <input {...p} type="tel" className={`input ${err('phone')}`} value={form.phone} onChange={set('phone')} placeholder="+92 300 0000000" />}
        </FormField>
        <FormField label={tr('Email (optional)')} error={errors.email}>
          {(p) => <input {...p} type="email" className={`input ${err('email')}`} value={form.email} onChange={set('email')} />}
        </FormField>
      </div>
      <FormField label={tr('Role')} error={errors.roleId} required>
        {(p) => (
          <select {...p} className={`input ${err('roleId')}`} value={form.roleId} onChange={set('roleId')}>
            <option value="">{tr('Select role…')}</option>
            {roles.map((r) => <option key={r.id} value={r.id}>{r.displayName}</option>)}
          </select>
        )}
      </FormField>
      <FormField label={tr('Counter')}>
        {(p) => (
          <select {...p} className="input" value={form.assignedWorkstation} onChange={set('assignedWorkstation')}>
            <option value="">{tr('Any counter')}</option>
            {workstations.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
        )}
      </FormField>
      <FormField label={tr('Employee code (optional)')}><input className="input" value={form.employeeCode} onChange={set('employeeCode')} placeholder={tr('EMP-006')} /></FormField>

      {!editing && (
        <>
          <FormField label={tr('Temporary password')} error={errors.password} hint={!errors.password ? tr(PASSWORD_HINT) : undefined} required
            trailing={<button type="button" className="text-label-md text-primary-container hover:underline" onClick={() => { setForm((f) => ({ ...f, password: generatePassword() })); setShowPw(true); setErrors((x) => ({ ...x, password: undefined })); }}>{tr('Auto-generate')}</button>}>
            {(p) => (
              <div className="relative">
                <input {...p} type={showPw ? 'text' : 'password'} className={`input !pe-10 font-mono ${err('password')}`} value={form.password} onChange={set('password')} autoComplete="new-password" />
                <button type="button" onClick={() => setShowPw((s) => !s)} aria-label={showPw ? tr('Hide password') : tr('Show password')} className="absolute end-3 top-1/2 -translate-y-1/2 text-faint"><span className="material-symbols-outlined">{showPw ? 'visibility_off' : 'visibility'}</span></button>
              </div>
            )}
          </FormField>
          <label className="flex items-center gap-2 text-body-md text-ink-2">
            <input type="checkbox" className="h-4 w-4 accent-primary-container" checked={form.mustChangePassword} onChange={set('mustChangePassword')} />
            {tr('Force password change on first login')}
          </label>
        </>
      )}
      <button type="submit" className="btn-primary w-full" disabled={busy}>{busy ? tr('Saving…') : editing ? tr('Save changes') : tr('Create user')}</button>
    </form>
  );
}
