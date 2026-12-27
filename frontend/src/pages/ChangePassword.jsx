import { tr } from '../i18n/tr';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { authApi } from '../api/services';
import { parseError } from '../api/client';
import FormField from '../components/ui/FormField';
import { PASSWORD_HINT, PASSWORD_RULE } from '../utils/format';

/** Forced on first login with a temporary password, also reachable from My profile. */
export default function ChangePassword() {
  const { user, applyNewToken, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState(null);
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => { setForm((f) => ({ ...f, [k]: e.target.value })); setErrors((x) => ({ ...x, [k]: undefined })); };

  const submit = async (e) => {
    e.preventDefault();
    setServerError(null);
    const er = {};
    if (!form.currentPassword) er.currentPassword = tr('Enter your current password.');
    if (!PASSWORD_RULE.test(form.newPassword)) er.newPassword = tr(PASSWORD_HINT);
    if (form.newPassword !== form.confirm) er.confirm = tr('Passwords do not match.');
    setErrors(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    try {
      const res = await authApi.changePassword({ currentPassword: form.currentPassword, newPassword: form.newPassword });
      await applyNewToken(res.accessToken);
      toast.success(tr('Password changed successfully.'));
      navigate('/dashboard', { replace: true });
    } catch (err) {
      const p = parseError(err);
      setServerError([p.message, ...p.details].join(' '));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-md">
      <div className="card p-6 sm:p-8">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#F59E0B1A] text-warning"><span className="material-symbols-outlined">key</span></span>
        <h1 className="mt-4 text-headline-md text-ink">{user?.mustChangePassword ? tr('Set a new password') : tr('Change password')}</h1>
        <p className="mt-1 text-body-md text-muted">
          {user?.mustChangePassword ? tr('You logged in with a temporary password. Choose your own before continuing.') : tr('Choose a strong password you do not use elsewhere.')}
        </p>
        <form onSubmit={submit} noValidate className="mt-6 space-y-4">
          {serverError && <div role="alert" className="rounded-lg border border-bad-line bg-bad-bg p-3 text-body-sm text-bad-fg">{serverError}</div>}
          <FormField label={tr('Current password')} error={errors.currentPassword} required>
            {(p) => <input {...p} type="password" autoComplete="current-password" className={`input ${errors.currentPassword ? 'input-error' : ''}`} value={form.currentPassword} onChange={set('currentPassword')} />}
          </FormField>
          <FormField label={tr('New password')} error={errors.newPassword} hint={tr(PASSWORD_HINT)} required>
            {(p) => <input {...p} type="password" autoComplete="new-password" className={`input ${errors.newPassword ? 'input-error' : ''}`} value={form.newPassword} onChange={set('newPassword')} />}
          </FormField>
          <FormField label={tr('Confirm new password')} error={errors.confirm} required>
            {(p) => <input {...p} type="password" autoComplete="new-password" className={`input ${errors.confirm ? 'input-error' : ''}`} value={form.confirm} onChange={set('confirm')} />}
          </FormField>
          <div className="flex gap-2 pt-2">
            <button type="submit" className="btn-primary flex-1" disabled={busy}>{busy ? tr('Saving…') : tr('Update password')}</button>
            {user?.mustChangePassword && <button type="button" className="btn-secondary" onClick={logout}>{tr('Log out')}</button>}
          </div>
        </form>
      </div>
    </div>
  );
}
