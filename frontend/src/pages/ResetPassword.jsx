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
  const [token, setToken] = useState(() => new URLSearchParams(hash.slice(1)).get('token') || '');
  const [pasted, setPasted] = useState('');
  const useLink = (e) => {
    e.preventDefault();
    const value = pasted.trim();
    const candidate = value.includes('#') ? new URLSearchParams(value.split('#')[1]).get('token') : value;
    if (!/^[a-f0-9]{64}$/.test(candidate || '')) {
      setError(tr('Paste the complete link from your reset email.'));
      return;
    }
    setToken(candidate);
    setPasted('');
    setError('');
  };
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
        : !/^[a-f0-9]{64}$/.test(token) ? <form className="space-y-4" onSubmit={useLink}>
            <FormField label={tr('Paste reset link')} error={error} required>
              {(p) => <input {...p} type="password" autoComplete="off" className="input" value={pasted} onChange={e => setPasted(e.target.value)} />}
            </FormField>
            <button className="btn-primary w-full">{tr('Continue')}</button>
          </form>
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
      {!done && <Link to="/forgot-password" className="mt-4 block text-label-md text-primary">{tr('Request a new link')}</Link>}
      <Link to="/login" className="mt-5 inline-block text-label-md text-primary hover:underline">{tr('Back to login')}</Link>
    </AuthCard>
  );
}
