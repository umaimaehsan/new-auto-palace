import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import AuthCard from '../components/AuthCard';
import FormField from '../components/ui/FormField';
import { passwordApi } from '../api/services';
import { parseError } from '../api/client';
import { PASSWORD_HINT, PASSWORD_RULE } from '../utils/format';
import { tr } from '../i18n/tr';

export default function ResetPassword() {
  const { hash } = useLocation();
  const token = new URLSearchParams(hash.slice(1)).get('token') || '';
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    if (!PASSWORD_RULE.test(password)) { setError(tr(PASSWORD_HINT)); return; }
    if (password !== again) { setError(tr('The two passwords do not match.')); return; }
    setBusy(true); setError('');
    try {
      await passwordApi.reset(token, password);
      setDone(true);
    } catch (err) {
      setError(tr(parseError(err).message));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthCard title={tr('Choose a new password')}>
      {done ? <p role="status" className="rounded-lg border border-ok-line bg-ok-bg p-3 text-body-md text-ok-fg">{tr('Your password has been changed. You can sign in now.')}</p>
        : !token ? <p role="alert" className="text-body-md text-bad-fg">{tr('This reset link is not valid or has expired. Please ask for a new one.')}</p>
          : (
            <form onSubmit={submit} noValidate className="space-y-4">
              <FormField label={tr('New password')} hint={tr(PASSWORD_HINT)} required>
                {(p) => <input {...p} type="password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" autoFocus />}
              </FormField>
              <FormField label={tr('Type it again')} required>
                {(p) => <input {...p} type="password" className="input" value={again} onChange={(e) => setAgain(e.target.value)} autoComplete="new-password" />}
              </FormField>
              {error && <p role="alert" className="text-body-sm text-danger">{error}</p>}
              <button className="btn-primary w-full" disabled={busy}>{tr(busy ? 'Saving…' : 'Change password')}</button>
            </form>
          )}
      <Link to="/login" className="mt-5 inline-block text-label-md text-primary hover:underline">{tr('Back to login')}</Link>
    </AuthCard>
  );
}
